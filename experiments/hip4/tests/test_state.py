"""Atomic state read/write."""

from hip4 import state


def test_roundtrip(tmp_path):
    p = tmp_path / "hip4_state.json"
    assert state.load_state(p) == {}  # missing -> empty
    data = {"active_coins": ["#1040", "#1041"], "last_mids": {"#1040": "0.0071"}}
    state.save_state(data, p)
    assert state.load_state(p) == data


def test_overwrite_leaves_no_temp_files(tmp_path):
    p = tmp_path / "hip4_state.json"
    state.save_state({"v": 1}, p)
    state.save_state({"v": 2}, p)
    assert state.load_state(p) == {"v": 2}
    # the atomic write must not leave .tmp turds behind
    leftovers = [f.name for f in tmp_path.iterdir() if f.name != "hip4_state.json"]
    assert leftovers == []


def test_save_creates_parent_dir(tmp_path):
    p = tmp_path / "nested" / "dir" / "hip4_state.json"
    state.save_state({"ok": True}, p)
    assert state.load_state(p) == {"ok": True}
