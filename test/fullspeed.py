"""Windows slows down programs without a window when the laptop is on battery, and the test browser has no window.
This asks Windows to run one browser and its helpers at normal speed. Usage: python fullspeed.py PROCESS_ID"""
import ctypes
import sys
from ctypes import wintypes as w

SNAPSHOT_PROCESSES, SET_INFORMATION, POWER_THROTTLING, EXECUTION_SPEED = 0x2, 0x0200, 4, 0x1


class Process(ctypes.Structure):
    _fields_ = [("size", w.DWORD), ("usage", w.DWORD), ("pid", w.DWORD), ("heap", ctypes.c_void_p), ("module", w.DWORD),
                ("threads", w.DWORD), ("parent", w.DWORD), ("priority", w.LONG), ("flags", w.DWORD), ("exe", w.WCHAR * 260)]


class Throttling(ctypes.Structure):
    _fields_ = [("version", w.ULONG), ("control", w.ULONG), ("state", w.ULONG)]


kernel = ctypes.WinDLL("kernel32", use_last_error=True)
kernel.CreateToolhelp32Snapshot.restype = kernel.OpenProcess.restype = w.HANDLE
kernel.Process32FirstW.argtypes = kernel.Process32NextW.argtypes = [w.HANDLE, ctypes.POINTER(Process)]
kernel.SetProcessInformation.argtypes = [w.HANDLE, ctypes.c_int, ctypes.c_void_p, w.DWORD]
kernel.CloseHandle.argtypes = [w.HANDLE]


def children():
    """Every running process, grouped by the one that started it."""
    snapshot = kernel.CreateToolhelp32Snapshot(SNAPSHOT_PROCESSES, 0)
    entry, found = Process(size=ctypes.sizeof(Process)), {}
    more = kernel.Process32FirstW(snapshot, ctypes.byref(entry))
    while more:
        found.setdefault(entry.parent, []).append((entry.pid, entry.exe.lower()))
        more = kernel.Process32NextW(snapshot, ctypes.byref(entry))
    kernel.CloseHandle(snapshot)
    return found


root, started_by, family = int(sys.argv[1]), children(), []
waiting = [root]
while waiting:
    pid = waiting.pop()
    family.append(pid)
    waiting += [child for child, exe in started_by.get(pid, []) if exe == "chrome.exe" and child not in family]
for pid in family:
    handle = kernel.OpenProcess(SET_INFORMATION, False, pid)
    if handle:
        never = Throttling(version=1, control=EXECUTION_SPEED, state=0)
        kernel.SetProcessInformation(handle, POWER_THROTTLING, ctypes.byref(never), ctypes.sizeof(never))
        kernel.CloseHandle(handle)
