"""Dataset audit: shape, missing, duplicates, class balance, single-column leakage."""
import sys
import pandas as pd

def _purity(feature, label):
    """In-sample accuracy of predicting the label from this one feature."""
    return label.groupby(feature).agg(lambda s: s.value_counts().iloc[0]).sum() / len(label)

def audit(df, label, threshold=0.98):
    if label not in df.columns:
        raise ValueError(f"label column {label!r} not found")
    df = df.dropna(subset=[label]) if df[label].isna().any() else df
    if df.empty or df[label].nunique() < 2:
        raise ValueError("need rows from at least two classes")
    y, leaks, constant = df[label], [], []
    for col in df.columns.drop(label):
        x = df[col].astype(str)
        if x.nunique() == 1:
            constant.append(col)
            continue
        how = "value"
        if x.nunique() > len(df) / 10:  # ID-like: purity of raw values is meaningless
            x, how = x.str.extract(r"^([A-Za-z]+)", expand=False).fillna(""), "prefix"
        score = _purity(x, y)
        if x.nunique() > 1 and score >= threshold:
            leaks.append({"column": col, "via": how, "purity": round(float(score), 3)})
    return {"rows": len(df), "columns": df.shape[1],
            "missing": int(df.isna().sum().sum()), "duplicates": int(df.duplicated().sum()),
            "classes": {str(k): int(v) for k, v in y.value_counts().items()},
            "constant": constant, "leaks": leaks}

if __name__ == "__main__":
    path, label = sys.argv[1], sys.argv[2]
    read = pd.read_excel if path.endswith(".xlsx") else pd.read_csv
    import json; print(json.dumps(audit(read(path), label), indent=2))
