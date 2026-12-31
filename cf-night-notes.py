#!/usr/bin/env python3
"""Optional local notes for CF Night and ~/gitgud, with no changes to either gitgud service.
Run 'python3 cf-night-notes.py install' once. Keep this file in place.
Use 'status' to check it or 'uninstall' to remove its socket and private key.
"""
import hmac
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import signal
import sys

# Use the same notebook operations, locks and timestamps as the installed CLI.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path.home() / "gitgud"))
import gitgud_cli as cli
from gitgud_contest_notes import ContestNotes
import gitgud_core as core
import gitgud_mashup as mashup
import gitgud_notes as notes
import gitgud_receiver as receiver
import gitgud_training as training

BASE = Path(os.getenv("XDG_CONFIG_HOME") or Path.home() / ".config")
SETTINGS = BASE / "cf-night" / "notes.json"
UNITS = BASE / "systemd" / "user"
NAME = "cf-night-notes"
MARK = "# Managed by cf-night-notes.py"
HOST = "127.0.0.1"
ENDPOINT = "/cf-night/v1/note"
AUTH = "x-cf-night-key"


class Refused(Exception):
    """A fixed message safe to show in the browser."""


def practice(handle, contest, index):
    _, user, tracker = core.cached_tracker(handle)
    active = user.get("active")
    if not active or not active.get("session_id") or type(active.get("picked_at")) is not int:
        return None
    page = tracker.problem_by_code(contest, index)
    if tracker.identify(active) == tracker.identify(page):
        return active
    # The cached catalog may omit one division even though the URL is an exact match.
    return active if (active.get("contestId"), active.get("index")) == (contest, index) else None


def record(payload, handle):
    if not isinstance(payload, dict) or set(payload) - {"mashup"} != {"mode", "contest", "index", "text", "confidence"}:
        raise Refused("Invalid note fields.")
    mode, contest, index = payload["mode"], payload["contest"], payload["index"]
    confidence, text, local = payload["confidence"], payload["text"], payload.get("mashup")
    if (mode not in ("auto", "practice", "vc", "live", "mashup", "start-vc", "start-live") or
            type(contest) is not int or not 1 <= contest <= 2147483647 or
            not isinstance(index, str) or not mashup.ORIGINAL_INDEX.fullmatch(index)):
        raise Refused("Invalid problem or mode.")
    if local is not None and (mode != "mashup" or not isinstance(local, str) or not re.fullmatch("[0-9a-f]{16}", local)):
        raise Refused("Invalid mashup.")
    if confidence is not None and (type(confidence) is not int or not 0 <= confidence <= 100):
        raise Refused("Confidence must be a whole number from 0 to 100.")
    if not isinstance(text, str) or not 0 < len(text) <= 4000 or not notes.clean(text) or re.search(
            r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ud800-\udfff]", text):
        raise Refused("Enter a note of up to 4000 characters.")
    handle = handle.lower()
    now = core.now_ts()
    manifest = None
    if mode == "mashup":
        records = mashup.History(core.data_dir() / "mashups.json").for_handle(handle)
        # gitgud attaches a mashup at its first report, usually after the contest. Until then, only the ID in the
        # contest's name says which one it is. Attaching is left to gitgud, which verifies the contest.
        found = ([r for r in records if r["contest_id"] == contest] or
                 [r for r in records if r["contest_id"] is None and r["manifest"]["id"] == local])
        if len(found) != 1:
            raise Refused("This Gym is not linked to a gitgud mashup. "
                          f"If it is your latest one, run gitgud mashup attach {contest}.")
        manifest = found[0]["manifest"]
        if index not in {p["letter"] for p in manifest["problems"]}:
            raise Refused("This letter is missing from the mashup.")

    active = practice(handle, contest, index) if mode in ("auto", "practice") else None
    if mode == "practice" and not active:
        raise Refused("Your active gitgud problem does not match this page.")

    def save(store):
        book = notes.Notebook(store.setdefault(handle, {}))
        if manifest:
            book.add_mashup(manifest["id"], index, text, confidence, now)
            return "mashup"
        selected = mode.removeprefix("start-")
        if mode == "auto":
            choices = ["practice"] if active else []
            for name, kind in cli.CONTEST_COMMANDS.items():
                context = ContestNotes(book, kind).current(now)
                if context and context["contest_id"] == contest:
                    choices.append(name)
            if len(choices) != 1:
                raise Refused("No unique session. Choose VC or Live to start one, or select Practice.")
            selected = choices[0]
        if selected == "practice":
            current = core.load_cache()[0].get(handle, {}).get("active") or {}
            if current.get("session_id") != active["session_id"]:
                raise Refused("Your practice session changed. Check the current problem.")
            book.add(active, text, confidence, now)
        else:
            target = ContestNotes(book, cli.CONTEST_COMMANDS[selected])
            if mode.startswith("start-"):
                # Use the CLI's idempotent start under the same notebook lock as the note.
                try:
                    target.start(contest, now)
                except training.ValidationError:
                    raise Refused(f"Another {selected} session is open. Run gitgud {selected} finish before switching.")
                context = target.require(now)
            else:
                try:
                    context = target.for_note(contest, index, now, lambda: core.offline_tracker(handle))
                except training.NotFoundError:
                    raise Refused(f"No {selected} history. Choose {selected.upper()} · start or resume for a new round.")
            target.add(context, index, text, confidence, now)
        return selected

    return training.update_json_file(core.NOTES_FILE, notes.load_store, save)


def answer(request, config):
    if not request:
        return 400, {"error": "Malformed request."}
    method, path, headers, raw = request
    if (headers.get("host") != f"{HOST}:{config['port']}" or
            not hmac.compare_digest(headers.get(AUTH, "").encode(), config["key"].encode())):
        return 403, {"error": "Pair CF Night with this computer again."}
    if (method, path) != ("POST", ENDPOINT):
        return 404, {"error": "Unknown endpoint."}
    if (len(raw) > 24576 or headers.get("content-type", "").split(";")[0] != "application/json"
            or len(raw) != int(headers.get("content-length", "0"))):
        return 400, {"error": "Invalid content."}
    try:
        payload = json.loads(raw.decode("utf-8"))
    except (ValueError, RecursionError):
        return 400, {"error": "Invalid JSON."}
    if payload == {"ping": True}:
        return 200, {"ok": True}
    try:
        saved = record(payload, config["handle"])
        return 200, {"ok": True, "mode": saved}
    except Refused as error:
        return 422, {"error": str(error)}
    except Exception:
        # Never return local paths, notebook text, problem identities or exception details.
        return 500, {"error": "Could not confirm the write. Check gitgud before retrying."}


def respond(config, reader, writer):
    status, result = answer(receiver.read_request(reader), config)
    body = json.dumps(result).encode()
    writer.write((f"HTTP/1.1 {status} {http.client.responses[status]}\r\nContent-Type: application/json\r\n"
                  f"Content-Length: {len(body)}\r\nCache-Control: no-store\r\n"
                  "X-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n").encode() + body)
    writer.flush()


def units(config):
    cmd = " ".join(map(receiver.quoted, (sys.executable, "-I", "-B", Path(__file__).resolve(), "receive")))
    return {NAME + ".socket": f"""{MARK}
[Unit]
Description=CF Night local notes
[Socket]
ListenStream={HOST}:{config["port"]}
Accept=yes
MaxConnections=6
[Install]
WantedBy=sockets.target
""", NAME + "@.service": f"""{MARK}
[Unit]
Description=CF Night note for gitgud
CollectMode=inactive-or-failed
[Service]
ExecStart={cmd}
StandardInput=socket
StandardOutput=socket
StandardError=journal
RuntimeMaxSec=20
NoNewPrivileges=yes
RestrictAddressFamilies=AF_UNIX
UMask=0077
"""}


def probe(config):
    conn = http.client.HTTPConnection(HOST, config["port"], timeout=8)
    try:
        conn.request("POST", ENDPOINT, '{"ping":true}', {"Content-Type": "application/json", AUTH:config["key"]})
        reply = conn.getresponse()
        if reply.status != 200 or json.loads(reply.read()) != {"ok": True}:
            raise RuntimeError("Local pairing check failed.")
    finally:
        conn.close()


def main(action):
    config = json.loads(SETTINGS.read_text()) if SETTINGS.exists() else None
    if config is not None and config.get("owner") != NAME:
        raise RuntimeError("Unrecognized settings. No changes made.")
    if action == "receive":
        signal.alarm(12)
        respond(config, sys.stdin.buffer, sys.stdout.buffer)
        return
    if action == "status":
        if not config:
            print("Not installed.")
        else:
            probe(config)
            print("CF Night is ready for", config["handle"])
        return
    if action not in ("install", "uninstall"):
        raise SystemExit("Usage: python3 cf-night-notes.py install | status | uninstall")
    run = receiver.systemctl
    run("show", "--property=Version")
    if not config:
        if action == "uninstall":
            return
        config = {"owner": NAME, "port": receiver.free_port(), "key": secrets.token_hex(32)}
    files = units(config)
    for name in files:
        path = UNITS / name
        if path.is_symlink() or (path.exists() and not path.read_text().startswith(MARK + "\n")):
            raise RuntimeError(f"{path} belongs to another service.")
    if action == "uninstall":
        if (UNITS / (NAME + ".socket")).exists():
            run("disable", "--now", NAME + ".socket")
        for name in files:
            (UNITS / name).unlink(missing_ok=True)
        SETTINGS.unlink(missing_ok=True)
        run("daemon-reload")
        print("Removed CF Night's local service. Your gitgud notes are unchanged.")
        return
    config["handle"] = cli.parse_args(["note"]).handle.lower()
    training.save_json(SETTINGS, config)
    UNITS.mkdir(parents=True, exist_ok=True)
    for name, content in files.items():
        (UNITS / name).write_text(content)
    run("daemon-reload")
    run("enable", NAME + ".socket")
    run("restart", NAME + ".socket")
    probe(config)
    print(f"Ready for {config['handle']}. On a problem, press Alt+N and paste this private pairing code.")
    print(f"night.{config['port']}.{config['key']}")


if __name__ == "__main__":
    try:
        main(sys.argv[1] if len(sys.argv) == 2 else "")
    except (OSError, RuntimeError, ValueError, http.client.HTTPException) as exc:
        raise SystemExit(f"CF Night: {exc}")

