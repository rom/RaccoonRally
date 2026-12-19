// Package sandbox confines the running Raccoon Rally server on Linux.
//
// It is applied after the listening sockets are open, the data directory
// exists and every file needed later has been located. Mechanisms, in the
// order they are applied:
//
//  1. privilege drop to an unprivileged user/group (only when started as root)
//  2. RLIMIT_CORE=0 and PR_SET_DUMPABLE=0 (no core dumps, no ptrace attach)
//  3. PR_SET_NO_NEW_PRIVS on every thread
//  4. Landlock: file system access limited to the given read-only and
//     read-write paths, TCP bind limited to the listening ports, TCP connect
//     forbidden, abstract unix sockets and signals scoped (as far as the
//     kernel's Landlock ABI supports it)
//  5. dropping all capabilities (effective, permitted, inheritable, ambient,
//     and the bounding set when possible) on every thread
//  6. a seccomp-bpf filter, synchronised to all threads, that rejects system
//     calls a game server never needs (module loading, mount, ptrace, bpf,
//     kexec, namespaces, execve, ...) with EPERM
//
// Go is multi-threaded before main runs, and most of these attributes are
// per thread. The package therefore uses syscall.AllThreadsSyscall (which
// requires CGO_ENABLED=0) for per-thread operations and
// SECCOMP_FILTER_FLAG_TSYNC for seccomp.
//
// The code is adapted from github.com/rom/arcadelauncher/internal/sandbox.
package sandbox

import "log/slog"

// Options selects what to apply.
type Options struct {
	// User / Group to switch to when running as root ("" = keep).
	User, Group string

	NoNewPrivs bool
	Landlock   bool
	Seccomp    bool
	DropCaps   bool

	// ReadOnly and ReadWrite are paths (files or directories) that remain
	// accessible under Landlock. Everything else is denied. Paths that do
	// not exist are skipped.
	ReadOnly  []string
	ReadWrite []string
	// BindPorts are the TCP ports the process may bind (already bound
	// listeners keep working regardless).
	BindPorts []int
	// ConnectPorts are the TCP ports the process may connect to (Landlock
	// ABI >= 4). The game server needs none.
	ConnectPorts []int

	// Strict turns "mechanism unavailable" warnings into errors.
	Strict bool

	Log *slog.Logger
}

// Report describes what was actually applied.
type Report struct {
	UserSwitched bool
	NoNewPrivs   bool
	LandlockABI  int // 0 = not applied
	CapsDropped  bool
	Seccomp      bool
}

// SystemReadPaths are read-only system files the server may still need
// after the sandbox is in place (time zones, TLS roots, name resolution).
var SystemReadPaths = []string{
	"/etc/ssl", "/etc/localtime", "/usr/share/zoneinfo", "/etc/resolv.conf", "/etc/hosts", "/etc/mime.types",
}
