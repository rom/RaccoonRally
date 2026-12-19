//go:build linux

package sandbox

import (
	"encoding/binary"
	"fmt"
	"log/slog"
	"os"
	"syscall"
	"unsafe"

	"golang.org/x/sys/unix"
)

// Landlock UAPI (include/uapi/linux/landlock.h). Defined here so the code
// does not depend on a particular x/sys version.
const (
	llCreateRulesetVersion = 1 << 0

	llRulePathBeneath = 1
	llRuleNetPort     = 2

	llFSExecute    = 1 << 0
	llFSWriteFile  = 1 << 1
	llFSReadFile   = 1 << 2
	llFSReadDir    = 1 << 3
	llFSRemoveDir  = 1 << 4
	llFSRemoveFile = 1 << 5
	llFSMakeChar   = 1 << 6
	llFSMakeDir    = 1 << 7
	llFSMakeReg    = 1 << 8
	llFSMakeSock   = 1 << 9
	llFSMakeFifo   = 1 << 10
	llFSMakeBlock  = 1 << 11
	llFSMakeSym    = 1 << 12
	llFSRefer      = 1 << 13 // ABI 2
	llFSTruncate   = 1 << 14 // ABI 3
	llFSIoctlDev   = 1 << 15 // ABI 5

	llNetBindTCP    = 1 << 0 // ABI 4
	llNetConnectTCP = 1 << 1 // ABI 4

	llScopeAbstractUnix = 1 << 0 // ABI 6
	llScopeSignal       = 1 << 1 // ABI 6
)

// handledFS returns all file system rights the given ABI knows about.
func handledFS(abi int) uint64 {
	m := uint64(llFSExecute | llFSWriteFile | llFSReadFile | llFSReadDir | llFSRemoveDir |
		llFSRemoveFile | llFSMakeChar | llFSMakeDir | llFSMakeReg | llFSMakeSock |
		llFSMakeFifo | llFSMakeBlock | llFSMakeSym)
	if abi >= 2 {
		m |= llFSRefer
	}
	if abi >= 3 {
		m |= llFSTruncate
	}
	if abi >= 5 {
		m |= llFSIoctlDev
	}
	return m
}

const fileRights = llFSExecute | llFSWriteFile | llFSReadFile | llFSTruncate | llFSIoctlDev

// LandlockABI returns the kernel's Landlock ABI version (0 = unsupported).
func LandlockABI() int {
	r, _, e := unix.Syscall(unix.SYS_LANDLOCK_CREATE_RULESET, 0, 0, llCreateRulesetVersion)
	if e != 0 {
		return 0
	}
	return int(r)
}

// rules are the resolved Landlock rules.
type rules struct {
	ro, rw        []string
	bind, connect []int
}

// landlockRuleset is a prepared ruleset, built while the process may still
// open every path (before a user switch), enforced later by restrict.
type landlockRuleset struct {
	fd  int
	abi int
	r   rules
}

// prepareLandlock creates the ruleset and adds all rules. Paths are opened
// (O_PATH) here, so they need not be reachable by the user the process
// switches to afterwards.
func prepareLandlock(r rules) (*landlockRuleset, error) {
	abi := LandlockABI()
	if abi < 1 {
		return nil, fmt.Errorf("landlock not supported or disabled by the kernel")
	}
	fs := handledFS(abi)

	// struct landlock_ruleset_attr grows with the ABI; pass only what the
	// kernel understands.
	var attr [3]uint64
	attr[0] = fs
	size := 8
	if abi >= 4 {
		attr[1] = llNetBindTCP | llNetConnectTCP
		size = 16
	}
	if abi >= 6 {
		attr[2] = llScopeAbstractUnix | llScopeSignal
		size = 24
	}
	rfd, _, e := unix.Syscall(unix.SYS_LANDLOCK_CREATE_RULESET, uintptr(unsafe.Pointer(&attr[0])), uintptr(size), 0)
	if e != 0 {
		return nil, fmt.Errorf("landlock_create_ruleset: %w", e)
	}
	ok := false
	defer func() {
		if !ok {
			unix.Close(int(rfd))
		}
	}()

	readRights := uint64(llFSReadFile | llFSReadDir)
	writeRights := readRights | llFSWriteFile | llFSRemoveFile | llFSRemoveDir | llFSMakeReg | llFSMakeDir
	if abi >= 3 {
		writeRights |= llFSTruncate
	}
	for _, p := range r.ro {
		if err := addPathRule(int(rfd), p, readRights&fs); err != nil {
			return nil, err
		}
	}
	for _, p := range r.rw {
		if err := addPathRule(int(rfd), p, writeRights&fs); err != nil {
			return nil, err
		}
	}
	if abi >= 4 {
		if err := addPortRules(int(rfd), llNetBindTCP, r.bind); err != nil {
			return nil, err
		}
		if err := addPortRules(int(rfd), llNetConnectTCP, r.connect); err != nil {
			return nil, err
		}
	}
	ok = true
	return &landlockRuleset{fd: int(rfd), abi: abi, r: r}, nil
}

// restrict enforces the ruleset on every thread and closes it.
func (l *landlockRuleset) restrict(log *slog.Logger) (int, error) {
	defer l.close()
	if _, _, e := syscall.AllThreadsSyscall(unix.SYS_LANDLOCK_RESTRICT_SELF, uintptr(l.fd), 0, 0); e != 0 {
		return 0, fmt.Errorf("landlock_restrict_self: %w", e)
	}
	log.Debug("landlock applied", "abi", l.abi, "ro", l.r.ro, "rw", l.r.rw, "bind", l.r.bind, "connect", l.r.connect)
	return l.abi, nil
}

// close releases the ruleset (idempotent).
func (l *landlockRuleset) close() {
	if l.fd >= 0 {
		unix.Close(l.fd)
		l.fd = -1
	}
}

func addPortRules(rulesetFD int, access uint64, ports []int) error {
	for _, port := range ports {
		// struct landlock_net_port_attr: u64 allowed_access, u64 port.
		var buf [16]byte
		binary.NativeEndian.PutUint64(buf[0:], access)
		binary.NativeEndian.PutUint64(buf[8:], uint64(port))
		if _, _, e := unix.Syscall6(unix.SYS_LANDLOCK_ADD_RULE, uintptr(rulesetFD), llRuleNetPort, uintptr(unsafe.Pointer(&buf[0])), 0, 0, 0); e != 0 {
			return fmt.Errorf("landlock net rule port %d: %w", port, e)
		}
	}
	return nil
}

func addPathRule(rulesetFD int, path string, access uint64) error {
	fd, err := unix.Open(path, unix.O_PATH|unix.O_CLOEXEC, 0)
	if err != nil {
		return fmt.Errorf("landlock: open %s: %w", path, err)
	}
	defer unix.Close(fd)
	if st, err := os.Stat(path); err == nil && !st.IsDir() {
		access &= fileRights
	}
	// struct landlock_path_beneath_attr is packed: u64 allowed_access, s32 parent_fd.
	var buf [12]byte
	binary.NativeEndian.PutUint64(buf[0:], access)
	binary.NativeEndian.PutUint32(buf[8:], uint32(int32(fd)))
	if _, _, e := unix.Syscall6(unix.SYS_LANDLOCK_ADD_RULE, uintptr(rulesetFD), llRulePathBeneath, uintptr(unsafe.Pointer(&buf[0])), 0, 0, 0); e != 0 {
		return fmt.Errorf("landlock_add_rule %s: %w", path, e)
	}
	return nil
}
