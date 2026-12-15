"""Give the runtime user a writable mount even on a new root-owned volume."""

import os
import sys

if __name__ == "__main__":
    if os.getuid() == 0:
        import pwd

        user = pwd.getpwnam("eclipse")
        os.chown("/data", user.pw_uid, user.pw_gid)
        os.setgroups([])
        os.setgid(user.pw_gid)
        os.setuid(user.pw_uid)
    os.umask(0o077)
    os.execv(sys.executable, [sys.executable, "/app/main.py"])
