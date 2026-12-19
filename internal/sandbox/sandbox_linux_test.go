//go:build linux

package sandbox

import (
	"errors"
	"io"
	"log/slog"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"testing"

	"golang.org/x/sys/unix"
)

// The sandbox is irreversible, so it is exercised in a child process: the
// test binary re-executes itself with SANDBOX_CHILD set.
func TestMain(m *testing.M) {
	if os.Getenv("SANDBOX_CHILD") != "" {
		os.Exit(child())
	}
	os.Exit(m.Run())
}

func child() int {
	allowed := os.Getenv("SANDBOX_ALLOWED")
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 10
	}
	port := ln.Addr().(*net.TCPAddr).Port
	rep, err := Apply(Options{
		NoNewPrivs: true, Landlock: true, Seccomp: true, DropCaps: true,
		ReadWrite: []string{allowed}, BindPorts: []int{port},
		Log: slog.New(slog.NewTextHandler(io.Discard, nil)),
	})
	if errors.Is(err, errCgo) {
		return 77
	}
	if err != nil {
		return 11
	}
	// allowed directory: write must work
	if err := os.WriteFile(filepath.Join(allowed, "ok"), []byte("x"), 0o600); err != nil {
		return 12
	}
	if rep.LandlockABI > 0 {
		// everything else is hidden
		if _, err := os.ReadFile("/etc/hostname"); err == nil {
			if _, err2 := os.Stat("/etc/hostname"); err2 == nil {
				return 13
			}
		}
	}
	if rep.Seccomp {
		// execve is blocked
		if err := exec.Command("/bin/true").Run(); err == nil {
			return 14
		}
		if err := syscall.Setuid(0); err == nil && os.Getuid() != 0 {
			return 15
		}
	}
	return 0
}

func TestSandboxInChild(t *testing.T) {
	dir := t.TempDir()
	cmd := exec.Command(os.Args[0], "-test.run=^$")
	cmd.Env = append(os.Environ(), "SANDBOX_CHILD=1", "SANDBOX_ALLOWED="+dir)
	err := cmd.Run()
	code := 0
	if ee, ok := err.(*exec.ExitError); ok {
		code = ee.ExitCode()
	} else if err != nil {
		t.Fatal(err)
	}
	switch code {
	case 0:
	case 77:
		t.Skip("test binary built with cgo; run with CGO_ENABLED=0")
	default:
		t.Fatalf("sandbox child failed with code %d", code)
	}
	if _, err := os.Stat(filepath.Join(dir, "ok")); err != nil {
		t.Fatal("child could not write to allowed dir")
	}
}

func TestFilterShape(t *testing.T) {
	f := buildFilter()
	if len(f) < 10 || len(f) > 4096 {
		t.Fatalf("filter length %d", len(f))
	}
	if f[len(f)-1].K != 0x7fff0000 {
		t.Fatal("last instruction must allow")
	}
}

func TestDeniedSyscalls(t *testing.T) {
	denied := map[uintptr]bool{}
	for _, nr := range DeniedSyscalls() {
		denied[nr] = true
	}
	for name, nr := range map[string]uintptr{
		"ptrace": unix.SYS_PTRACE, "mount": unix.SYS_MOUNT, "umount2": unix.SYS_UMOUNT2,
		"kexec_load": unix.SYS_KEXEC_LOAD, "kexec_file_load": unix.SYS_KEXEC_FILE_LOAD, "bpf": unix.SYS_BPF,
		"init_module": unix.SYS_INIT_MODULE, "finit_module": unix.SYS_FINIT_MODULE, "delete_module": unix.SYS_DELETE_MODULE,
		"pivot_root": unix.SYS_PIVOT_ROOT, "swapon": unix.SYS_SWAPON, "swapoff": unix.SYS_SWAPOFF,
		"reboot": unix.SYS_REBOOT, "setns": unix.SYS_SETNS, "unshare": unix.SYS_UNSHARE, "keyctl": unix.SYS_KEYCTL,
		"add_key": unix.SYS_ADD_KEY, "request_key": unix.SYS_REQUEST_KEY, "perf_event_open": unix.SYS_PERF_EVENT_OPEN,
		"userfaultfd": unix.SYS_USERFAULTFD, "process_vm_readv": unix.SYS_PROCESS_VM_READV,
		"process_vm_writev": unix.SYS_PROCESS_VM_WRITEV, "open_by_handle_at": unix.SYS_OPEN_BY_HANDLE_AT,
		"personality": unix.SYS_PERSONALITY, "acct": unix.SYS_ACCT, "quotactl": unix.SYS_QUOTACTL,
		"execve": unix.SYS_EXECVE, "execveat": unix.SYS_EXECVEAT,
	} {
		if !denied[nr] {
			t.Errorf("%s is not denied", name)
		}
	}
	for _, nr := range []uintptr{unix.SYS_READ, unix.SYS_WRITE, unix.SYS_ACCEPT4, unix.SYS_RENAMEAT, unix.SYS_FSYNC} {
		if denied[nr] {
			t.Errorf("syscall %d is needed by the server but denied", nr)
		}
	}
}
