"""NR Mart Data Audit, Cleaning, and Exploratory Data Analysis Pipeline.

Reads raw CSVs from data/raw/, audits 4 data quality dimensions, writes
standardized datasets to data/clean/, and computes executive KPIs and EDA
metrics into data/clean/analysis_results.json.
"""

from __future__ import annotations

import collections
import csv
import datetime as dt
import json
import os
import re
import statistics
from typing import Any

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(BASE_DIR, "data", "raw")
CLEAN_DIR = os.path.join(BASE_DIR, "data", "clean")
CUTOFF_DT = dt.datetime(2024, 12, 31, 23, 59, 59)

PROVINCE_MAP = {
    "บุรีรัมย์": "บุรีรัมย์",
    "buriram": "บุรีรัมย์",
    "จ.บุรีรัมย์": "บุรีรัมย์",
    "นครราชสีมา": "นครราชสีมา",
    "nakhon ratchasima": "นครราชสีมา",
    "จ.นครราชสีมา": "นครราชสีมา",
    "โคราช": "นครราชสีมา",
    "สุรินทร์": "สุรินทร์",
    "surin": "สุรินทร์",
    "จ.สุรินทร์": "สุรินทร์",
    "ศรีสะเกษ": "ศรีสะเกษ",
    "sisaket": "ศรีสะเกษ",
    "จ.ศรีสะเกษ": "ศรีสะเกษ",
    "ขอนแก่น": "ขอนแก่น",
    "khon kaen": "ขอนแก่น",
    "จ.ขอนแก่น": "ขอนแก่น",
}

GENDER_MAP = {
    "f": "F",
    "female": "F",
    "หญิง": "F",
    "ญ": "F",
    "m": "M",
    "male": "M",
    "ชาย": "M",
    "ช": "M",
    "": "Unknown",
}

CHANNEL_MAP = {
    "หน้าร้าน": "หน้าร้าน",
    "store": "หน้าร้าน",
    "line": "LINE",
    "ไลน์": "LINE",
    "line oa": "LINE",
    "online": "Online",
    "ออนไลน์": "Online",
    "": "Unknown",
}

CATEGORY_MAP = {
    "เครื่องดื่ม": "เครื่องดื่ม",
    "beverage": "เครื่องดื่ม",
    "ของใช้ในบ้าน": "ของใช้ในบ้าน",
    "ของใช้ส่วนตัว": "ของใช้ส่วนตัว",
    "personal care": "ของใช้ส่วนตัว",
    "ขนมขบเคี้ยว": "ขนมขบเคี้ยว",
    "ขนม": "ขนมขบเคี้ยว",
    "อาหารแห้ง": "อาหารแห้ง",
    "dry food": "อาหารแห้ง",
    "เครื่องปรุง": "เครื่องปรุงรส",
    "เครื่องปรุงรส": "เครื่องปรุงรส",
    "seasoning": "เครื่องปรุงรส",
}


def load_csv(filename: str) -> list[dict[str, str]]:
    """Load a UTF-8 CSV file from RAW_DIR as a list of dicts."""
    path = os.path.join(RAW_DIR, filename)
    with open(path, "r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def save_csv(filename: str, fieldnames: list[str], rows: list[dict[str, Any]]) -> None:
    """Write rows to CLEAN_DIR as UTF-8 CSV."""
    os.makedirs(CLEAN_DIR, exist_ok=True)
    path = os.path.join(CLEAN_DIR, filename)
    with open(path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def parse_date_flexible(raw: str) -> tuple[dt.datetime | None, bool]:
    """Parse date/datetime across ISO, DD/MM/YYYY, DD-Mon-YYYY; return (dt, was_be)."""
    s = raw.strip()
    if not s:
        return None, False

    was_be = False
    # Handle DD/MM/YYYY [HH:MM]
    m = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$", s)
    if m:
        day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
        hh = int(m.group(4) or 0)
        mm = int(m.group(5) or 0)
        ss = int(m.group(6) or 0)
        if year >= 2400:
            year -= 543
            was_be = True
        return dt.datetime(year, month, day, hh, mm, ss), was_be

    # Handle YYYY-MM-DD [HH:MM[:SS]]
    m = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$", s)
    if m:
        year, month, day = int(m.group(1)), int(m.group(2)), int(m.group(3))
        hh = int(m.group(4) or 0)
        mm = int(m.group(5) or 0)
        ss = int(m.group(6) or 0)
        if year >= 2400:
            year -= 543
            was_be = True
        return dt.datetime(year, month, day, hh, mm, ss), was_be

    # Handle DD-Mon-YYYY [HH:MM]
    for fmt in ("%d-%b-%Y %H:%M", "%d-%b-%Y"):
        try:
            parsed = dt.datetime.strptime(s, fmt)
            if parsed.year >= 2400:
                parsed = parsed.replace(year=parsed.year - 543)
                was_be = True
            return parsed, was_be
        except ValueError:
            pass

    return None, False


def parse_price(raw: str) -> tuple[float | None, str]:
    """Parse numeric price removing currency symbols; return (value, issue_tag)."""
    s = raw.strip()
    if not s:
        return None, "missing"
    cleaned = s.replace("฿", "").replace("บาท", "").replace(",", "").strip()
    try:
        val = float(cleaned)
        tag = "currency_text" if cleaned != s else "ok"
        return val, tag
    except ValueError:
        return None, "unparseable"


def normalize_province(raw: str) -> str:
    """Standardize province names across Thai/English/abbreviations."""
    key = raw.strip().lower()
    return PROVINCE_MAP.get(key, raw.strip() or "Unknown")


def normalize_gender(raw: str) -> str:
    """Standardize gender into M, F, or Unknown."""
    return GENDER_MAP.get(raw.strip().lower(), "Unknown")


def normalize_channel(raw: str) -> str:
    """Standardize sales channel into หน้าร้าน, Online, LINE, or Unknown."""
    return CHANNEL_MAP.get(raw.strip().lower(), "Unknown")


def normalize_category(raw: str) -> str:
    """Standardize product category into 6 canonical Thai categories."""
    return CATEGORY_MAP.get(raw.strip().lower(), raw.strip() or "Unknown")


def parse_size_to_base(raw: str) -> tuple[float | None, str]:
    """Convert product size into standardized base unit (g, ml, pcs)."""
    s = raw.strip().lower()
    m = re.match(r"^([\d.]+)\s*(kg|g|l|ml|pcs)$", s)
    if not m:
        return None, "unknown"
    val = float(m.group(1))
    unit = m.group(2)
    if unit == "kg":
        return val * 1000.0, "g"
    if unit == "l":
        return val * 1000.0, "ml"
    return val, unit


def main() -> None:
    audit: dict[str, Any] = {"tables": {}, "dimensions": {}}

    # 1. Clean branches.csv
    raw_branches = load_csv("branches.csv")
    clean_branches: list[dict[str, Any]] = []
    branch_map: dict[str, dict[str, Any]] = {}
    for b in raw_branches:
        od, _ = parse_date_flexible(b["open_date"])
        rec = {
            "branch_code": b["branch_code"].strip().upper(),
            "branch_name": b["branch_name"].strip(),
            "province": normalize_province(b["province"]),
            "open_date": od.strftime("%Y-%m-%d") if od else "",
            "floor_area_sqm": float(b["floor_area_sqm"]),
        }
        clean_branches.append(rec)
        branch_map[rec["branch_code"]] = rec
    save_csv(
        "branches_clean.csv",
        ["branch_code", "branch_name", "province", "open_date", "floor_area_sqm"],
        clean_branches,
    )
    audit["tables"]["branches"] = {"raw_rows": len(raw_branches), "clean_rows": len(clean_branches)}

    # 2. Clean products.csv
    raw_products = load_csv("products.csv")
    seen_prod: dict[str, dict[str, Any]] = {}
    prod_dupes = 0
    prod_missing_cost = 0
    prod_cat_standardized = 0

    for p in raw_products:
        pid = p["product_id"].strip().upper()
        if pid in seen_prod:
            prod_dupes += 1
            continue
        raw_cat = p["category"]
        cat = normalize_category(raw_cat)
        if cat != raw_cat:
            prod_cat_standardized += 1
        lp, _ = parse_price(p["list_price"])
        cp, cp_tag = parse_price(p["cost_price"])
        if cp is None:
            prod_missing_cost += 1
        size_val, size_unit = parse_size_to_base(p["size"])
        seen_prod[pid] = {
            "product_id": pid,
            "product_name": p["product_name"].strip(),
            "category": cat,
            "size_raw": p["size"].strip(),
            "size_std_value": size_val if size_val is not None else "",
            "size_std_unit": size_unit,
            "list_price": lp,
            "cost_price": cp,
            "cost_imputed": False,
        }

    # Impute missing cost_price using category median cost-to-list ratio
    cat_ratios: dict[str, list[float]] = collections.defaultdict(list)
    for p in seen_prod.values():
        if p["cost_price"] is not None and p["list_price"]:
            cat_ratios[p["category"]].append(p["cost_price"] / p["list_price"])

    for p in seen_prod.values():
        if p["cost_price"] is None and p["list_price"]:
            ratio = statistics.median(cat_ratios[p["category"]]) if cat_ratios[p["category"]] else 0.75
            p["cost_price"] = round(p["list_price"] * ratio, 2)
            p["cost_imputed"] = True

    clean_products = list(seen_prod.values())
    save_csv(
        "products_clean.csv",
        [
            "product_id", "product_name", "category", "size_raw",
            "size_std_value", "size_std_unit", "list_price", "cost_price", "cost_imputed",
        ],
        clean_products,
    )
    audit["tables"]["products"] = {
        "raw_rows": len(raw_products),
        "clean_rows": len(clean_products),
        "duplicates_removed": prod_dupes,
        "missing_cost_imputed": prod_missing_cost,
        "categories_standardized": prod_cat_standardized,
    }

    # 3. Clean customers.csv
    raw_customers = load_csv("customers.csv")
    seen_cust: dict[str, dict[str, Any]] = {}
    cust_be_dates = 0
    cust_missing_gender = 0
    cust_invalid_age = 0
    for c in raw_customers:
        cid = c["customer_id"].strip().upper()
        if cid in seen_cust:
            continue
        bd, bd_be = parse_date_flexible(c["birth_date"])
        sd, sd_be = parse_date_flexible(c["signup_date"])
        if bd_be or sd_be:
            cust_be_dates += 1
        gender = normalize_gender(c["gender"])
        if gender == "Unknown":
            cust_missing_gender += 1
        age_2024 = (2024 - bd.year) if bd else None
        if age_2024 is not None and (age_2024 < 10 or age_2024 > 100):
            cust_invalid_age += 1
        seen_cust[cid] = {
            "customer_id": cid,
            "gender": gender,
            "birth_date": bd.strftime("%Y-%m-%d") if bd else "",
            "age_2024": age_2024 if age_2024 is not None else "",
            "province": normalize_province(c["province"]),
            "member_tier": c["member_tier"].strip(),
            "signup_date": sd.strftime("%Y-%m-%d") if sd else "",
            "phone": c["phone"].strip(),
        }
    clean_customers = list(seen_cust.values())
    save_csv(
        "customers_clean.csv",
        ["customer_id", "gender", "birth_date", "age_2024", "province", "member_tier", "signup_date", "phone"],
        clean_customers,
    )
    audit["tables"]["customers"] = {
        "raw_rows": len(raw_customers),
        "clean_rows": len(clean_customers),
        "be_dates_converted": cust_be_dates,
        "missing_gender": cust_missing_gender,
        "invalid_age": cust_invalid_age,
    }

    # 4. Clean orders.csv
    raw_orders = load_csv("orders.csv")
    seen_orders: dict[str, dict[str, Any]] = {}
    order_dupes = 0
    order_be_dates = 0
    order_after_cutoff = 0
    order_orphan_branch = 0
    order_lowercase_branch = 0
    order_orphan_customer = 0
    order_non_member = 0
    order_discount_decimal_fixed = 0
    order_missing_channel = 0
    order_before_branch_open = 0
    order_before_cust_signup = 0

    for o in raw_orders:
        oid = o["order_id"].strip().upper()
        if oid in seen_orders:
            order_dupes += 1
            continue
        odt, was_be = parse_date_flexible(o["order_datetime"])
        if was_be:
            order_be_dates += 1
        if odt is None or odt > CUTOFF_DT:
            order_after_cutoff += 1
            continue

        raw_bc = o["branch_code"].strip()
        bc = raw_bc.upper()
        if raw_bc != bc:
            order_lowercase_branch += 1
        if bc not in branch_map:
            order_orphan_branch += 1
            continue

        b_open = dt.datetime.strptime(branch_map[bc]["open_date"], "%Y-%m-%d")
        if odt < b_open:
            order_before_branch_open += 1

        cid = o["customer_id"].strip().upper()
        if not cid:
            order_non_member += 1
            cid_clean = "GUEST"
        elif cid not in seen_cust:
            order_orphan_customer += 1
            cid_clean = "GUEST"
        else:
            cid_clean = cid
            c_signup = dt.datetime.strptime(seen_cust[cid]["signup_date"], "%Y-%m-%d")
            if odt < c_signup:
                order_before_cust_signup += 1

        ch = normalize_channel(o["channel"])
        if ch == "Unknown":
            order_missing_channel += 1

        disc = float(o["discount_pct"])
        if 0 < disc < 1.0:
            disc = round(disc * 100.0, 2)
            order_discount_decimal_fixed += 1

        seen_orders[oid] = {
            "order_id": oid,
            "order_datetime": odt.strftime("%Y-%m-%d %H:%M:%S"),
            "order_date": odt.strftime("%Y-%m-%d"),
            "order_month": odt.strftime("%Y-%m"),
            "branch_code": bc,
            "customer_id": cid_clean,
            "is_member": cid_clean != "GUEST",
            "channel": ch,
            "payment_method": o["payment_method"].strip(),
            "discount_pct": disc,
        }

    clean_orders = list(seen_orders.values())
    save_csv(
        "orders_clean.csv",
        [
            "order_id", "order_datetime", "order_date", "order_month",
            "branch_code", "customer_id", "is_member", "channel",
            "payment_method", "discount_pct",
        ],
        clean_orders,
    )
    audit["tables"]["orders"] = {
        "raw_rows": len(raw_orders),
        "clean_rows": len(clean_orders),
        "duplicates_removed": order_dupes,
        "be_dates_converted": order_be_dates,
        "after_cutoff_removed": order_after_cutoff,
        "lowercase_branch_fixed": order_lowercase_branch,
        "orphan_branch_removed": order_orphan_branch,
        "orphan_customer_mapped_guest": order_orphan_customer,
        "non_member_orders": order_non_member,
        "discount_decimal_fixed": order_discount_decimal_fixed,
        "missing_channel": order_missing_channel,
        "before_branch_open": order_before_branch_open,
        "before_cust_signup": order_before_cust_signup,
    }

    # 5. Clean order_items.csv
    raw_items = load_csv("order_items.csv")
    seen_lines: set[str] = set()
    clean_items: list[dict[str, Any]] = []
    item_orphan_order = 0
    item_orphan_product = 0
    item_qty_nonpos = 0
    item_price_currency_fixed = 0
    item_price_imputed = 0

    for it in raw_items:
        lid = it["line_id"].strip()
        if lid in seen_lines:
            continue
        seen_lines.add(lid)
        oid = it["order_id"].strip().upper()
        pid = it["product_id"].strip().upper()
        if oid not in seen_orders:
            item_orphan_order += 1
            continue
        if pid not in seen_prod:
            item_orphan_product += 1
            continue
        qty = int(float(it["qty"]))
        if qty <= 0:
            item_qty_nonpos += 1
            continue
        up, tag = parse_price(it["unit_price"])
        if tag == "currency_text":
            item_price_currency_fixed += 1
        elif up is None:
            up = seen_prod[pid]["list_price"]
            item_price_imputed += 1

        disc_pct = seen_orders[oid]["discount_pct"]
        cost_unit = seen_prod[pid]["cost_price"]
        gross_before_disc = qty * up
        net_sales = qty * up * (1.0 - disc_pct / 100.0)
        cogs = qty * cost_unit
        gross_profit = net_sales - cogs

        clean_items.append({
            "line_id": lid,
            "order_id": oid,
            "product_id": pid,
            "qty": qty,
            "unit_price": round(up, 2),
            "discount_pct": disc_pct,
            "gross_before_disc": round(gross_before_disc, 2),
            "net_sales": round(net_sales, 2),
            "cogs": round(cogs, 2),
            "gross_profit": round(gross_profit, 2),
        })

    save_csv(
        "order_items_clean.csv",
        [
            "line_id", "order_id", "product_id", "qty", "unit_price",
            "discount_pct", "gross_before_disc", "net_sales", "cogs", "gross_profit",
        ],
        clean_items,
    )
    audit["tables"]["order_items"] = {
        "raw_rows": len(raw_items),
        "clean_rows": len(clean_items),
        "orphan_order_removed": item_orphan_order,
        "orphan_product_removed": item_orphan_product,
        "qty_nonpos_removed": item_qty_nonpos,
        "price_currency_fixed": item_price_currency_fixed,
        "price_missing_imputed": item_price_imputed,
    }

    # --- EDA & Executive Answers ---
    total_net_sales = sum(i["net_sales"] for i in clean_items)
    total_gross_profit = sum(i["gross_profit"] for i in clean_items)
    total_cogs = sum(i["cogs"] for i in clean_items)
    total_qty = sum(i["qty"] for i in clean_items)
    total_orders = len({i["order_id"] for i in clean_items})

    # Q1: Branch performance
    branch_agg: dict[str, dict[str, Any]] = {
        bc: {
            "branch_code": bc,
            "branch_name": b["branch_name"],
            "province": b["province"],
            "floor_area_sqm": b["floor_area_sqm"],
            "net_sales": 0.0,
            "gross_profit": 0.0,
            "orders": set(),
            "qty": 0,
        }
        for bc, b in branch_map.items()
    }
    for it in clean_items:
        bc = seen_orders[it["order_id"]]["branch_code"]
        branch_agg[bc]["net_sales"] += it["net_sales"]
        branch_agg[bc]["gross_profit"] += it["gross_profit"]
        branch_agg[bc]["orders"].add(it["order_id"])
        branch_agg[bc]["qty"] += it["qty"]

    q1_branches = []
    for bc, d in branch_agg.items():
        n_ord = len(d["orders"])
        ns = d["net_sales"]
        gp = d["gross_profit"]
        q1_branches.append({
            "branch_code": bc,
            "branch_name": d["branch_name"],
            "province": d["province"],
            "floor_area_sqm": d["floor_area_sqm"],
            "orders": n_ord,
            "qty": d["qty"],
            "net_sales": round(ns, 2),
            "gross_profit": round(gp, 2),
            "gross_margin_pct": round(gp / ns * 100, 2) if ns else 0.0,
            "aov": round(ns / n_ord, 2) if n_ord else 0.0,
            "sales_per_sqm": round(ns / d["floor_area_sqm"], 2),
        })
    q1_branches.sort(key=lambda x: x["net_sales"], reverse=True)

    # Q2: Seasonality (Monthly & Category x Month)
    monthly_agg: dict[str, dict[str, Any]] = collections.defaultdict(
        lambda: {"net_sales": 0.0, "gross_profit": 0.0, "orders": set(), "qty": 0}
    )
    cat_month_agg: dict[str, dict[str, float]] = collections.defaultdict(
        lambda: collections.defaultdict(float)
    )
    cat_agg: dict[str, dict[str, float]] = collections.defaultdict(
        lambda: {"net_sales": 0.0, "gross_profit": 0.0, "qty": 0}
    )
    for it in clean_items:
        m = seen_orders[it["order_id"]]["order_month"]
        cat = seen_prod[it["product_id"]]["category"]
        monthly_agg[m]["net_sales"] += it["net_sales"]
        monthly_agg[m]["gross_profit"] += it["gross_profit"]
        monthly_agg[m]["orders"].add(it["order_id"])
        monthly_agg[m]["qty"] += it["qty"]
        cat_month_agg[cat][m] += it["net_sales"]
        cat_agg[cat]["net_sales"] += it["net_sales"]
        cat_agg[cat]["gross_profit"] += it["gross_profit"]
        cat_agg[cat]["qty"] += it["qty"]

    q2_monthly = [
        {
            "month": m,
            "orders": len(d["orders"]),
            "qty": d["qty"],
            "net_sales": round(d["net_sales"], 2),
            "gross_profit": round(d["gross_profit"], 2),
            "gross_margin_pct": round(d["gross_profit"] / d["net_sales"] * 100, 2) if d["net_sales"] else 0.0,
        }
        for m, d in sorted(monthly_agg.items())
    ]
    q2_categories = [
        {
            "category": cat,
            "qty": d["qty"],
            "net_sales": round(d["net_sales"], 2),
            "gross_profit": round(d["gross_profit"], 2),
            "gross_margin_pct": round(d["gross_profit"] / d["net_sales"] * 100, 2) if d["net_sales"] else 0.0,
            "peak_month": max(cat_month_agg[cat].items(), key=lambda x: x[1])[0],
            "peak_month_sales": round(max(cat_month_agg[cat].items(), key=lambda x: x[1])[1], 2),
            "low_month": min(cat_month_agg[cat].items(), key=lambda x: x[1])[0],
            "low_month_sales": round(min(cat_month_agg[cat].items(), key=lambda x: x[1])[1], 2),
        }
        for cat, d in sorted(cat_agg.items(), key=lambda x: x[1]["net_sales"], reverse=True)
    ]

    # Q3: Discount effectiveness
    disc_agg: dict[float, dict[str, Any]] = collections.defaultdict(
        lambda: {"orders": set(), "net_sales": 0.0, "gross_profit": 0.0, "gross_before": 0.0, "qty": 0, "loss_lines": 0}
    )
    for it in clean_items:
        dp = it["discount_pct"]
        disc_agg[dp]["orders"].add(it["order_id"])
        disc_agg[dp]["net_sales"] += it["net_sales"]
        disc_agg[dp]["gross_profit"] += it["gross_profit"]
        disc_agg[dp]["gross_before"] += it["gross_before_disc"]
        disc_agg[dp]["qty"] += it["qty"]
        if it["gross_profit"] < 0:
            disc_agg[dp]["loss_lines"] += 1

    q3_discounts = []
    for dp, d in sorted(disc_agg.items()):
        n_ord = len(d["orders"])
        ns = d["net_sales"]
        gp = d["gross_profit"]
        q3_discounts.append({
            "discount_pct": dp,
            "orders": n_ord,
            "order_share_pct": round(n_ord / total_orders * 100, 2),
            "net_sales": round(ns, 2),
            "gross_profit": round(gp, 2),
            "gross_margin_pct": round(gp / ns * 100, 2) if ns else 0.0,
            "aov": round(ns / n_ord, 2) if n_ord else 0.0,
            "avg_gp_per_order": round(gp / n_ord, 2) if n_ord else 0.0,
            "avg_items_per_order": round(d["qty"] / n_ord, 2) if n_ord else 0.0,
            "loss_lines": d["loss_lines"],
        })

    # Q4: Channel trends
    chan_agg: dict[str, dict[str, Any]] = collections.defaultdict(
        lambda: {"orders": set(), "net_sales": 0.0, "gross_profit": 0.0}
    )
    chan_month: dict[str, dict[str, float]] = collections.defaultdict(
        lambda: collections.defaultdict(float)
    )
    for it in clean_items:
        o = seen_orders[it["order_id"]]
        ch = o["channel"]
        m = o["order_month"]
        chan_agg[ch]["orders"].add(it["order_id"])
        chan_agg[ch]["net_sales"] += it["net_sales"]
        chan_agg[ch]["gross_profit"] += it["gross_profit"]
        chan_month[m][ch] += it["net_sales"]

    q4_channels = []
    for ch, d in sorted(chan_agg.items(), key=lambda x: x[1]["net_sales"], reverse=True):
        n_ord = len(d["orders"])
        ns = d["net_sales"]
        gp = d["gross_profit"]
        q4_channels.append({
            "channel": ch,
            "orders": n_ord,
            "sales_share_pct": round(ns / total_net_sales * 100, 2),
            "net_sales": round(ns, 2),
            "gross_profit": round(gp, 2),
            "gross_margin_pct": round(gp / ns * 100, 2) if ns else 0.0,
            "aov": round(ns / n_ord, 2) if n_ord else 0.0,
        })

    q4_monthly_mix = []
    for m in sorted(chan_month.keys()):
        m_tot = sum(chan_month[m].values())
        row = {"month": m, "total": round(m_tot, 2)}
        for ch in ["หน้าร้าน", "Online", "LINE", "Unknown"]:
            val = chan_month[m].get(ch, 0.0)
            row[f"{ch}_sales"] = round(val, 2)
            row[f"{ch}_pct"] = round(val / m_tot * 100, 2) if m_tot else 0.0
        q4_monthly_mix.append(row)

    # Q5: Customer segmentation (Tier & Walk-in)
    tier_agg: dict[str, dict[str, Any]] = collections.defaultdict(
        lambda: {"customers": set(), "orders": set(), "net_sales": 0.0, "gross_profit": 0.0}
    )
    for it in clean_items:
        cid = seen_orders[it["order_id"]]["customer_id"]
        tier = "Non-Member (Walk-in)" if cid == "GUEST" else seen_cust[cid]["member_tier"]
        tier_agg[tier]["customers"].add(cid)
        tier_agg[tier]["orders"].add(it["order_id"])
        tier_agg[tier]["net_sales"] += it["net_sales"]
        tier_agg[tier]["gross_profit"] += it["gross_profit"]

    q5_tiers = []
    for tier, d in sorted(tier_agg.items(), key=lambda x: x[1]["net_sales"], reverse=True):
        n_ord = len(d["orders"])
        n_cust = len(d["customers"]) if tier != "Non-Member (Walk-in)" else 0
        ns = d["net_sales"]
        gp = d["gross_profit"]
        q5_tiers.append({
            "segment": tier,
            "active_members": n_cust,
            "orders": n_ord,
            "sales_share_pct": round(ns / total_net_sales * 100, 2),
            "net_sales": round(ns, 2),
            "gross_profit": round(gp, 2),
            "gross_margin_pct": round(gp / ns * 100, 2) if ns else 0.0,
            "aov": round(ns / n_ord, 2) if n_ord else 0.0,
            "orders_per_member": round(n_ord / n_cust, 2) if n_cust else 0.0,
            "sales_per_member": round(ns / n_cust, 2) if n_cust else 0.0,
        })

    results = {
        "audit": audit,
        "overall": {
            "total_orders": total_orders,
            "total_line_items": len(clean_items),
            "total_qty": total_qty,
            "total_net_sales": round(total_net_sales, 2),
            "total_cogs": round(total_cogs, 2),
            "total_gross_profit": round(total_gross_profit, 2),
            "overall_gross_margin_pct": round(total_gross_profit / total_net_sales * 100, 2),
            "overall_aov": round(total_net_sales / total_orders, 2),
        },
        "q1_branches": q1_branches,
        "q2_monthly": q2_monthly,
        "q2_categories": q2_categories,
        "q3_discounts": q3_discounts,
        "q4_channels": q4_channels,
        "q4_monthly_mix": q4_monthly_mix,
        "q5_tiers": q5_tiers,
    }

    with open(os.path.join(CLEAN_DIR, "analysis_results.json"), "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)

    # Build compact interactive bundle for web dashboard
    order_rollup: dict[str, dict[str, Any]] = {}
    for it in clean_items:
        oid = it["order_id"]
        o = seen_orders[oid]
        cat = seen_prod[it["product_id"]]["category"]
        if oid not in order_rollup:
            cid = o["customer_id"]
            seg = "Non-Member" if cid == "GUEST" else seen_cust[cid]["member_tier"]
            order_rollup[oid] = {
                "id": oid,
                "dt": o["order_date"],
                "m": o["order_month"],
                "b": o["branch_code"],
                "ch": o["channel"],
                "pm": o["payment_method"],
                "d": o["discount_pct"],
                "s": seg,
                "ns": 0.0,
                "gp": 0.0,
                "q": 0,
                "ll": 0,
                "cats": collections.defaultdict(lambda: [0.0, 0.0, 0]),
            }
        rec = order_rollup[oid]
        rec["ns"] += it["net_sales"]
        rec["gp"] += it["gross_profit"]
        rec["q"] += it["qty"]
        if it["gross_profit"] < 0:
            rec["ll"] += 1
        rec["cats"][cat][0] += it["net_sales"]
        rec["cats"][cat][1] += it["gross_profit"]
        rec["cats"][cat][2] += it["qty"]

    compact_orders = []
    for rec in order_rollup.values():
        rec["ns"] = round(rec["ns"], 2)
        rec["gp"] = round(rec["gp"], 2)
        rec["cats"] = {
            k: [round(v[0], 2), round(v[1], 2), v[2]]
            for k, v in rec["cats"].items()
        }
        compact_orders.append(rec)

    dashboard_bundle = {
        "meta": {
            "cutoff": "2024-12-31 23:59",
            "generated_at": dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        },
        "branches": clean_branches,
        "audit": audit["tables"],
        "overall": results["overall"],
        "orders": compact_orders,
    }
    with open(os.path.join(CLEAN_DIR, "dashboard_bundle.json"), "w", encoding="utf-8") as f:
        json.dump(dashboard_bundle, f, ensure_ascii=False, separators=(",", ":"))

    with open(os.path.join(CLEAN_DIR, "dashboard_bundle.js"), "w", encoding="utf-8") as f:
        f.write("window.NRMART_BUNDLE = ")
        json.dump(dashboard_bundle, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")

    print(json.dumps(results["overall"], ensure_ascii=False, indent=2))
    print("AUDIT:", json.dumps(audit["tables"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
