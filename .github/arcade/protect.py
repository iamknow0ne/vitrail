"""Read the latest Pages source as data only. Commit repairs as one fast-forward."""
import base64
import hashlib
import json
import os
import subprocess
import tempfile
from pathlib import Path
from prepare import files, prepare


def api(path, body=None, method="POST"):
    args = ["gh", "api", "repos/" + os.environ["GITHUB_REPOSITORY"] + "/" + path]
    if body is not None:
        args += ["--method", method, "--input", "-"]
    result = subprocess.check_output(args, input=json.dumps(body).encode() if body is not None else None)
    return json.loads(result)


def sha(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()


def protect(site):
    branch = os.environ["PAGES_SOURCE"]
    prefix = os.environ["SITE_ROOT"]
    parent = api("git/ref/heads/" + branch)["object"]["sha"]
    tree = api("git/trees/" + parent + "?recursive=1")
    if tree["truncated"]:
        raise RuntimeError("Incomplete source tree")
    entries = {item["path"]: item for item in tree["tree"]}
    # Only read the allowlisted web files. Never check out or execute a build.
    for name in files():
        entry = entries.get(prefix + name)
        if not entry:
            continue
        if entry["mode"] not in ("100644", "100755"):
            raise ValueError("Unexpected file type for " + name)
        path = site / name
        path.parent.mkdir(parents=True, exist_ok=True)
        backup = Path(__file__).parent / "files" / name
        if backup.exists() and sha(backup.read_bytes()) == entry["sha"]:
            data = backup.read_bytes()
        else:
            blob = api("git/blobs/" + entry["sha"])
            data = base64.b64decode(blob["content"])
            if sha(data) != entry["sha"]:
                raise RuntimeError("Incomplete download for " + name)
        path.write_bytes(data)
    updated = prepare(site)
    if not updated:
        return
    patch = []
    for name, data in updated.items():
        key = prefix + name
        digest = sha(data)
        backup = Path(__file__).parent / "files" / name
        if not backup.exists() or sha(backup.read_bytes()) != digest:
            digest = api("git/blobs", {"content": base64.b64encode(data).decode(),
                                       "encoding": "base64"})["sha"]
        patch.append({"path": key, "type": "blob", "sha": digest,
                      "mode": entries.get(key, {}).get("mode", "100644")})
    new_tree = api("git/trees", {"base_tree": tree["sha"], "tree": patch})["sha"]
    commit = api("git/commits", {"message": "Restore arcade pairing and home-screen files",
                                 "parents": [parent], "tree": new_tree})["sha"]
    api("git/refs/heads/" + branch, {"sha": commit, "force": False}, "PATCH")
    print("Repaired", branch, commit)
    # GITHUB_TOKEN pushes alone do not start a new Pages build.
    api("pages/builds", {})
    print("Requested Pages rebuild")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as temp:
        protect(Path(temp))
