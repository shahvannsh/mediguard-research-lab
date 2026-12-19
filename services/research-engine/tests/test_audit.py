import pathlib, sys, pandas as pd, pytest
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from audit import audit

def frame():
    n = range(100)
    return pd.DataFrame({"id": [f"{'G' if i%2 else 'C'}_{i}" for i in n],
        "flag": ["Y" if i%2 else "N" for i in n], "noise": [i%4//2 for i in n],
        "same": ["x"]*100, "label": ["g" if i%2 else "c" for i in n]})

def test_leaks_and_constant():
    r = audit(frame(), "label")
    assert {(l["column"], l["via"]) for l in r["leaks"]} == {("id","prefix"), ("flag","value")}
    assert r["constant"] == ["same"] and r["classes"] == {"c":50, "g":50}

def test_input_not_modified():
    d = frame(); before = d.copy(); audit(d, "label")
    pd.testing.assert_frame_equal(d, before)

@pytest.mark.parametrize("d,label", [(frame(),"nope"), (frame().assign(label="g"),"label")])
def test_rejects_bad_input(d, label):
    with pytest.raises(ValueError): audit(d, label)
