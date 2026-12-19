"""
Excel report builder for the PV Calculator webapp.
Called by server.py /export/excel endpoint.
Returns a BytesIO object containing the .xlsx workbook.
"""
from io import BytesIO
from datetime import date as _date

import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.chart import BarChart, Reference

# Wording asked for by PVGIS, reports included.
PVGIS_CREDIT = 'Data and calculations based on PVGIS – © European Union, Joint Research Centre'

# ── colour palette ────────────────────────────────────────────────────────────
_NAVY   = 'FF1B3A6B'
_BLUE   = 'FF2B5BA8'
_LTBLUE = 'FFD6E4F7'
_YELL   = 'FFFFFACD'
_GREEN  = 'FFE8F5E9'
_GRAY   = 'FFF0F0F0'
_WHITE  = 'FFFFFFFF'
_SUBHDR = 'FFEEF3FA'
_ROW_ALT= 'FFFAFAFA'

MONTHS       = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
DAYS_PER_MON = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

# ── style helpers ─────────────────────────────────────────────────────────────
def _font(size=10, bold=False, color='FF000000'):
    return Font(name='Calibri', size=size, bold=bold, color=color)

def _fill(hex_c):
    return PatternFill(fill_type='solid', fgColor=hex_c)

def _border():
    s = Side(style='thin', color='FFCCCCCC')
    return Border(left=s, right=s, top=s, bottom=s)

def _center():
    return Alignment(horizontal='center', vertical='center')

def _left():
    return Alignment(horizontal='left', vertical='center')

def _right():
    return Alignment(horizontal='right', vertical='center')

def _put(ws, row, col, value, bold=False, fill_hex=_WHITE, num_fmt=None,
         align=None, border=False, font_size=10, color='FF000000'):
    c = ws.cell(row=row, column=col, value=value)
    c.font  = _font(font_size, bold, color)
    c.fill  = _fill(fill_hex)
    if num_fmt: c.number_format = num_fmt
    if align:   c.alignment = align
    if border:  c.border = _border()
    return c


# ── section header (merged, dark blue) ───────────────────────────────────────
def _sec(ws, row, title, ncols=3):
    ws.merge_cells(f'A{row}:{chr(64+ncols)}{row}')
    c = _put(ws, row, 1, f'  {title}', bold=True, fill_hex=_BLUE,
             align=_left(), font_size=10, color='FFFFFFFF')
    ws.row_dimensions[row].height = 20
    return row + 1


# ── label | value | unit row ─────────────────────────────────────────────────
def _row(ws, row, label, value, unit='', input_=False, num_fmt=None):
    vfill = _YELL if input_ else _WHITE
    _put(ws, row, 1, label,  fill_hex=_GRAY, border=True)
    c = _put(ws, row, 2, value, bold=input_, fill_hex=vfill,
             num_fmt=num_fmt, align=_right(), border=True)
    _put(ws, row, 3, unit,   fill_hex=_WHITE, border=True,
         font_size=9, color='FF666666')
    return row + 1, c   # return next row AND the value cell


# ══════════════════════════════════════════════════════════════════════════════
def build_excel_report(data: dict) -> BytesIO:
    mode  = data.get('mode', 'simple')
    site  = data.get('site',  {})
    geo   = data.get('geometry', {})
    sim   = data.get('simulation', {})
    fin   = data.get('financials', {})
    mod   = data.get('module')      # None for simple
    inv   = data.get('inverter')    # None for simple
    sd    = data.get('string_design')  # None for simple
    sp    = data.get('simple_params', {})

    cap_kwp    = float(sim.get('capacity_kwp') or sp.get('peakpower') or 0)
    annual_kwh = float(sim.get('annual_kwh', 0))
    monthly    = [float(v) for v in sim.get('monthly_kwh', [0]*12)]
    irr_y      = sim.get('irr_y')     # annual POA kWh/m²
    peak_kw    = sim.get('peak_kw')

    # Financial scalars (stored as decimals in the sheet, input as %)
    f_cost     = float(fin.get('cost', 0))
    f_subsidy  = float(fin.get('subsidy', 0))
    f_tariff   = float(fin.get('tariff', 0.12))
    f_escalate = float(fin.get('escalation', 2.0)) / 100   # store as decimal
    f_degrad   = float(fin.get('degradation', 0.5)) / 100  # store as decimal
    f_om       = float(fin.get('om', 10))
    f_discount = float(fin.get('discount', 5.0)) / 100     # store as decimal
    f_life     = int(fin.get('lifetime', 25))

    wb = openpyxl.Workbook()

    # ══════════════════════════════════════════════════════════
    # SHEET 1 — Inputs & Assumptions
    # ══════════════════════════════════════════════════════════
    ws1 = wb.active
    ws1.title = '1_Inputs'
    ws1.column_dimensions['A'].width = 34
    ws1.column_dimensions['B'].width = 20
    ws1.column_dimensions['C'].width = 32

    r = 1
    # Title
    ws1.merge_cells(f'A{r}:C{r}')
    _put(ws1, r, 1, 'Solar PV Feasibility Report',
         bold=True, fill_hex=_NAVY, align=_left(), font_size=14, color='FFFFFFFF')
    ws1.row_dimensions[r].height = 30
    r += 1

    # Subtitle
    mode_lbl = 'Advanced — pvlib ModelChain + CEC' if mode == 'advanced' else 'Simple — PVGIS PVcalc'
    ws1.merge_cells(f'A{r}:C{r}')
    _put(ws1, r, 1, f'Generated: {_date.today().isoformat()}   |   Mode: {mode_lbl}   |   {PVGIS_CREDIT}',
         fill_hex=_SUBHDR, align=_left(), font_size=9, color='FF444444')
    ws1.row_dimensions[r].height = 18
    r += 2

    # SITE & LOCATION
    r = _sec(ws1, r, 'SITE & LOCATION')
    r, _ = _row(ws1, r, 'Latitude', site.get('lat'), '°N', input_=True, num_fmt='0.00000')
    r, _ = _row(ws1, r, 'Longitude', site.get('lon'), '°E', input_=True, num_fmt='0.00000')
    r, _ = _row(ws1, r, 'Weather data source', 'PVGIS typical meteorological year (API 5.2)')
    r += 1

    # ARRAY GEOMETRY
    r = _sec(ws1, r, 'ARRAY GEOMETRY')
    track = geo.get('tracking', 'fixed')
    tracking_lbl = {'fixed': 'Fixed tilt', 'single-axis': 'Single-axis tracker', 'dual-axis': 'Dual-axis tracker'}.get(track, track)
    if track == 'fixed':
        r, _ = _row(ws1, r, 'Tilt angle', geo.get('tilt'), '° from horizontal', input_=True)
        az = geo.get('azimuth', 0)
        r, _ = _row(ws1, r, 'Azimuth', az, '° (0 = South, + = East)', input_=True)
    r, _ = _row(ws1, r, 'Tracking type', tracking_lbl)
    r += 1

    # MODULE / SYSTEM PARAMETERS
    if mode == 'advanced' and mod:
        r = _sec(ws1, r, 'MODULE PARAMETERS (CEC)')
        r, _ = _row(ws1, r, 'Model name', mod.get('name', '—'))
        r, _ = _row(ws1, r, 'Nameplate power — Pmax (STC)', mod.get('Pmax_W'), 'W', num_fmt='0.0')
        r, _ = _row(ws1, r, 'Voltage at Pmax — Vmp (STC)',  mod.get('Vmp_V'),  'V', num_fmt='0.00')
        r, _ = _row(ws1, r, 'Open-circuit voltage — Voc (STC)', mod.get('Voc_V'), 'V', num_fmt='0.00')
        r, _ = _row(ws1, r, 'Current at Pmax — Imp (STC)', mod.get('Imp_A'), 'A', num_fmt='0.000')
        r, _ = _row(ws1, r, 'Short-circuit current — Isc (STC)', mod.get('Isc_A'), 'A', num_fmt='0.000')
        if mod.get('gamma_pdc'):
            r, _ = _row(ws1, r, 'Temp. coefficient of Pmax (γ)', mod.get('gamma_pdc'), '%/°C', num_fmt='0.000')
        if mod.get('area_m2'):
            r, _ = _row(ws1, r, 'Module area', mod.get('area_m2'), 'm²', num_fmt='0.000')
        r += 1

        if inv:
            r = _sec(ws1, r, 'INVERTER PARAMETERS')
            r, _ = _row(ws1, r, 'Model name', inv.get('name', '—'))
            paco_kw = (inv.get('Paco_W') or 0) / 1000
            r, _ = _row(ws1, r, 'Rated AC power — Paco', paco_kw, 'kW', num_fmt='0.0')
            # CEC inverters have no datasheet limits, only MPPT window and rated current
            vdc_label = 'Max DC voltage — Vdcmax' if inv.get('_custom') else 'DC voltage limit used (MPPT upper limit)'
            r, _ = _row(ws1, r, vdc_label, inv.get('Vdcmax_V'), 'V')
            if inv.get('Idc_rated_A'):
                r, _ = _row(ws1, r, 'Rated DC input current (not a limit)', inv.get('Idc_rated_A'), 'A', num_fmt='0.0')
            if inv.get('Idcmax_A'):
                r, _ = _row(ws1, r, 'Max DC input current — Idcmax', inv.get('Idcmax_A'), 'A', num_fmt='0.0')
            if inv.get('eta_pct'):
                r, _ = _row(ws1, r, 'CEC inverter efficiency', inv.get('eta_pct'), '%', num_fmt='0.0')
            if inv.get('Mppt_low_V') and inv.get('Mppt_high_V'):
                r, _ = _row(ws1, r, 'MPPT voltage range',
                             f"{inv['Mppt_low_V']}–{inv['Mppt_high_V']}", 'V')
            r += 1

        if sd:
            r = _sec(ws1, r, 'STRING DESIGN')
            r, _ = _row(ws1, r, 'Modules per string (MPS)', sd.get('mps'), '', input_=True)
            r, _ = _row(ws1, r, 'Strings per inverter', sd.get('strings_per_inv'), '', input_=True)
            r, _ = _row(ws1, r, 'Number of inverters', sd.get('n_inverters'), '', input_=True)
            r, _ = _row(ws1, r, 'DC/AC ratio (ILR)', sd.get('dc_ac_ratio'), '', num_fmt='0.00')
            if mod.get('Vmp_V') and sd.get('mps'):
                r, _ = _row(ws1, r, 'String voltage at Pmax (Vmp×MPS)',
                             round(mod['Vmp_V'] * sd['mps'], 1), 'V', num_fmt='0.0')
            if mod.get('Isc_A') and sd.get('strings_per_inv') and inv and inv.get('Idcmax_A'):
                total_isc = round(mod['Isc_A'] * sd['strings_per_inv'], 1)
                idcmax    = inv['Idcmax_A']
                ok        = total_isc <= idcmax
                status    = f"✓ OK ({total_isc} A ≤ {idcmax} A)" if ok else f"⚠ EXCEEDS ({total_isc} A > {idcmax} A)"
                r, c_isc = _row(ws1, r, 'Idcmax check  (strings × Isc)', total_isc, status, num_fmt='0.0')
                c_isc.fill = _fill('FFE8F5E9' if ok else 'FFFFE8E8')
            r += 1

        r = _sec(ws1, r, 'CALCULATION MODELS')
        r, _ = _row(ws1, r, 'Irradiance transposition', 'Perez (1990) via pvlib')
        r, _ = _row(ws1, r, 'Cell temperature', 'SAPM (Sandia) — open-rack glass/glass')
        r, _ = _row(ws1, r, 'DC power', 'CEC 5-parameter (De Soto et al.)')
        r, _ = _row(ws1, r, 'AC power', 'Sandia inverter model (PVWatts for custom)')
        r += 1

    else:
        r = _sec(ws1, r, 'SYSTEM PARAMETERS')
        r, _ = _row(ws1, r, 'Installed DC capacity', cap_kwp, 'kWp', input_=True, num_fmt='0.0')
        r, _ = _row(ws1, r, 'PV technology', sp.get('pvtech', 'crystSi'))
        r, _ = _row(ws1, r, 'Combined system losses', sp.get('loss_pct'), '%', input_=True, num_fmt='0.0')
        r += 1
        r = _sec(ws1, r, 'CALCULATION MODELS')
        r, _ = _row(ws1, r, 'Irradiance & yield engine', 'PVGIS PVcalc')
        r, _ = _row(ws1, r, 'Irradiance transposition', 'Perez (1990) via pvlib')
        r, _ = _row(ws1, r, 'Cell temperature', 'SAPM (Sandia) — open-rack glass/glass')
        r += 1

    # FINANCIAL ASSUMPTIONS — track exact row numbers for Sheet 3 formula refs
    r = _sec(ws1, r, 'FINANCIAL ASSUMPTIONS')
    r_cost_gross = r
    r, _ = _row(ws1, r, 'System cost (before incentives)', f_cost, '$', input_=True, num_fmt='#,##0')
    r_subsidy = r
    r, _ = _row(ws1, r, 'Incentive / subsidy', f_subsidy, '$', input_=True, num_fmt='#,##0')

    # Net cost = formula
    r_net_cost = r
    ws1.cell(r, 1).value = 'Net investment (cost − subsidy)'
    ws1.cell(r, 1).font  = _font()
    ws1.cell(r, 1).fill  = _fill(_GRAY)
    ws1.cell(r, 1).border = _border()
    ws1.cell(r, 2).value  = f'=B{r_cost_gross}-B{r_subsidy}'
    ws1.cell(r, 2).font   = _font(bold=True)
    ws1.cell(r, 2).fill   = _fill(_GREEN)
    ws1.cell(r, 2).number_format = '#,##0'
    ws1.cell(r, 2).alignment = _right()
    ws1.cell(r, 2).border = _border()
    ws1.cell(r, 3).value  = '$'
    ws1.cell(r, 3).font   = _font(9, color='FF666666')
    ws1.cell(r, 3).fill   = _fill(_WHITE)
    ws1.cell(r, 3).border = _border()
    r += 1

    r_tariff = r
    r, _ = _row(ws1, r, 'Electricity tariff (Year 1)', f_tariff, '$/kWh', input_=True, num_fmt='0.000')
    r_escalate = r
    r, _ = _row(ws1, r, 'Tariff annual escalation', f_escalate, '%/yr', input_=True, num_fmt='0.0%')
    r_degrad = r
    r, _ = _row(ws1, r, 'Module degradation rate', f_degrad, '%/yr', input_=True, num_fmt='0.00%')
    r_om = r
    r, _ = _row(ws1, r, 'O&M cost', f_om, '$/kWp/yr', input_=True, num_fmt='0.00')
    r_cap = r
    r, _ = _row(ws1, r, 'Installed capacity', cap_kwp, 'kWp', num_fmt='0.00')
    r_discount = r
    r, _ = _row(ws1, r, 'Discount rate (WACC)', f_discount, '%', input_=True, num_fmt='0.00%')
    r_life = r
    r, _ = _row(ws1, r, 'Project lifetime', f_life, 'years', input_=True)

    # Note legend
    r += 1
    ws1.merge_cells(f'A{r}:C{r}')
    _put(ws1, r, 1, 'Yellow fill = editable input   |   Green fill = formula result',
         fill_hex=_SUBHDR, align=_left(), font_size=8, color='FF666666')

    # ══════════════════════════════════════════════════════════
    # SHEET 2 — Yield Results
    # ══════════════════════════════════════════════════════════
    ws2 = wb.create_sheet('2_Yield')
    ws2.column_dimensions['A'].width = 8
    ws2.column_dimensions['B'].width = 7
    ws2.column_dimensions['C'].width = 20
    ws2.column_dimensions['D'].width = 20
    ws2.column_dimensions['E'].width = 14
    ws2.column_dimensions['F'].width = 16

    r2 = 1
    ws2.merge_cells(f'A{r2}:F{r2}')
    _put(ws2, r2, 1, 'Yield Results — PVGIS TMY + pvlib Simulation',
         bold=True, fill_hex=_NAVY, align=_left(), font_size=13, color='FFFFFFFF')
    ws2.row_dimensions[r2].height = 26
    r2 += 1

    note = ('Monthly AC energy is the pvlib simulation output (read-only hardcoded values). '
            'Formulas for specific yield, PR, and CF reference the capacity in 1_Inputs sheet.')
    ws2.merge_cells(f'A{r2}:F{r2}')
    c_note = _put(ws2, r2, 1, note, fill_hex=_SUBHDR, align=_left(), font_size=8, color='FF555555')
    c_note.alignment = Alignment(wrap_text=True, vertical='center', horizontal='left')
    ws2.row_dimensions[r2].height = 28
    r2 += 2

    # Table header
    hdrs = ['Month', 'Days', 'AC Energy\n(kWh)', 'Specific Yield\n(kWh/kWp)', '% of Annual', 'Daily Avg\n(kWh/day)']
    for ci, h in enumerate(hdrs, 1):
        c = _put(ws2, r2, ci, h, bold=True, fill_hex=_BLUE,
                 align=Alignment(horizontal='center', vertical='center', wrap_text=True),
                 border=True, color='FFFFFFFF')
    ws2.row_dimensions[r2].height = 30
    r2 += 1

    mon_start = r2
    for mi, (mon, days, kwh) in enumerate(zip(MONTHS, DAYS_PER_MON, monthly)):
        rf = _ROW_ALT if mi % 2 else _WHITE
        _put(ws2, r2, 1, mon,   bold=True, fill_hex=_GRAY,  align=_center(), border=True)
        _put(ws2, r2, 2, days,  fill_hex=_WHITE, align=_center(), border=True)
        _put(ws2, r2, 3, round(kwh, 1), fill_hex=_WHITE, num_fmt='#,##0.0',
             align=_right(), border=True)
        # Specific yield formula — references capacity in Sheet 1
        ws2.cell(r2, 4).value         = f"=IFERROR(C{r2}/'1_Inputs'!B{r_cap},0)"
        ws2.cell(r2, 4).number_format = '0.0'
        ws2.cell(r2, 4).fill  = _fill(_WHITE)
        ws2.cell(r2, 4).font  = _font()
        ws2.cell(r2, 4).border = _border()
        ws2.cell(r2, 4).alignment = _right()
        r2 += 1

    mon_end = r2 - 1

    # Fill % of Annual and Daily Avg (need annual row first — calculated below)
    # Annual total row
    ann_row = r2
    _put(ws2, r2, 1, 'Annual', bold=True, fill_hex=_LTBLUE, align=_center(), border=True)
    ws2.cell(r2, 2).value = f'=SUM(B{mon_start}:B{mon_end})'
    ws2.cell(r2, 2).font  = _font(bold=True); ws2.cell(r2, 2).fill = _fill(_LTBLUE)
    ws2.cell(r2, 2).number_format = '0'; ws2.cell(r2, 2).border = _border()
    ws2.cell(r2, 2).alignment = _center()
    ws2.cell(r2, 3).value = f'=SUM(C{mon_start}:C{mon_end})'
    ws2.cell(r2, 3).font  = _font(bold=True); ws2.cell(r2, 3).fill = _fill(_LTBLUE)
    ws2.cell(r2, 3).number_format = '#,##0.0'; ws2.cell(r2, 3).border = _border()
    ws2.cell(r2, 3).alignment = _right()
    ws2.cell(r2, 4).value = f"=IFERROR(C{r2}/'1_Inputs'!B{r_cap},0)"
    ws2.cell(r2, 4).font  = _font(bold=True); ws2.cell(r2, 4).fill = _fill(_LTBLUE)
    ws2.cell(r2, 4).number_format = '0.0'; ws2.cell(r2, 4).border = _border()
    ws2.cell(r2, 4).alignment = _right()
    _put(ws2, r2, 5, 1.0, bold=True, fill_hex=_LTBLUE, num_fmt='0%', align=_right(), border=True)
    ws2.cell(r2, 6).value = f'=C{r2}/365'
    ws2.cell(r2, 6).font  = _font(bold=True); ws2.cell(r2, 6).fill = _fill(_LTBLUE)
    ws2.cell(r2, 6).number_format = '0.0'; ws2.cell(r2, 6).border = _border()
    ws2.cell(r2, 6).alignment = _right()
    r2 += 1

    # Now back-fill % of Annual and Daily Avg for monthly rows
    for mi, row_i in enumerate(range(mon_start, mon_end + 1)):
        ws2.cell(row_i, 5).value = f'=IFERROR(C{row_i}/C{ann_row},0)'
        ws2.cell(row_i, 5).number_format = '0.0%'
        ws2.cell(row_i, 5).font = _font(); ws2.cell(row_i, 5).fill = _fill(_WHITE)
        ws2.cell(row_i, 5).border = _border(); ws2.cell(row_i, 5).alignment = _right()
        ws2.cell(row_i, 6).value = f'=IFERROR(C{row_i}/B{row_i},0)'
        ws2.cell(row_i, 6).number_format = '0.0'
        ws2.cell(row_i, 6).font = _font(); ws2.cell(row_i, 6).fill = _fill(_WHITE)
        ws2.cell(row_i, 6).border = _border(); ws2.cell(row_i, 6).alignment = _right()

    r2 += 1

    # KEY PERFORMANCE INDICATORS
    r2 = _sec(ws2, r2, 'KEY PERFORMANCE INDICATORS', ncols=6)

    def _kpi2(label, formula_or_val, unit, num_fmt=None):
        nonlocal r2
        _put(ws2, r2, 1, label, fill_hex=_GRAY, border=True)
        ws2.merge_cells(f'B{r2}:C{r2}')
        c = ws2.cell(r2, 2, value=formula_or_val)
        c.font = _font(bold=True); c.fill = _fill(_GREEN)
        c.border = _border()
        if num_fmt: c.number_format = num_fmt
        c.alignment = _right()
        ws2.merge_cells(f'D{r2}:F{r2}')
        _put(ws2, r2, 4, unit, fill_hex=_WHITE, border=True, font_size=9, color='FF666666')
        r2 += 1

    _kpi2('Annual specific yield',
          f"=IFERROR(C{ann_row}/'1_Inputs'!B{r_cap},0)", 'kWh/kWp/yr', '0')
    if irr_y:
        _kpi2('Performance ratio (PR)',
              f"=IFERROR(C{ann_row}/({irr_y}*'1_Inputs'!B{r_cap}),0)",
              f'— POA irradiation: {irr_y:.0f} kWh/m²/yr', '0.0%')
    _kpi2('Capacity factor',
          f"=IFERROR(C{ann_row}/('1_Inputs'!B{r_cap}*8760),0)",
          '— annual AC energy ÷ (capacity × 8760 h)', '0.0%')
    if irr_y:
        _kpi2('Annual POA irradiation', irr_y, 'kWh/m²/yr', '0')

    r2 += 1
    # Methodology note
    r2 = _sec(ws2, r2, 'METHODOLOGY', ncols=6)
    methods = [
        ('Weather data', f'PVGIS TMY (Typical Meteorological Year), hourly. {PVGIS_CREDIT}'),
        ('Irradiance transposition', 'Perez (1990) model — separates beam, diffuse, and ground-reflected components onto tilted plane'),
        ('Cell temperature', 'SAPM (Sandia Array Performance Model) — accounts for POA irradiance, ambient temperature, and wind speed'),
    ]
    if mode == 'advanced':
        methods += [
            ('DC power model', 'CEC 5-parameter (De Soto et al. 2006) — full one-diode IV-curve computation from CEC database parameters'),
            ('AC power model', 'Sandia inverter model (or PVWatts simplified for custom inverters) — clips at Paco'),
        ]
    else:
        methods += [
            ('Yield computation', f'PVGIS PVcalc simplified model — combined loss factor {sp.get("loss_pct", 14)}%'),
        ]
    for label, desc in methods:
        _put(ws2, r2, 1, label, bold=True, fill_hex=_GRAY, border=True)
        ws2.merge_cells(f'B{r2}:F{r2}')
        c = _put(ws2, r2, 2, desc, fill_hex=_WHITE, border=True, font_size=9)
        c.alignment = Alignment(wrap_text=True, vertical='center', horizontal='left')
        ws2.row_dimensions[r2].height = 18
        r2 += 1

    # ══════════════════════════════════════════════════════════
    # SHEET 3 — Summary & Financials
    # ══════════════════════════════════════════════════════════
    ws3 = wb.create_sheet('3_Summary')
    ws3.column_dimensions['A'].width = 30
    ws3.column_dimensions['B'].width = 16
    ws3.column_dimensions['C'].width = 18
    ws3.column_dimensions['D'].width = 4    # spacer
    ws3.column_dimensions['E'].width = 18
    ws3.column_dimensions['F'].width = 16
    ws3.column_dimensions['G'].width = 16

    r3 = 1
    ws3.merge_cells(f'A{r3}:G{r3}')
    _put(ws3, r3, 1, 'Executive Summary & Financial Analysis',
         bold=True, fill_hex=_NAVY, align=_left(), font_size=14, color='FFFFFFFF')
    ws3.row_dimensions[r3].height = 30
    r3 += 1
    ws3.merge_cells(f'A{r3}:G{r3}')
    _put(ws3, r3, 1,
         f'Generated: {_date.today().isoformat()}   |   Capacity: {cap_kwp:.1f} kWp   |   '
         f'Year-1 yield: {annual_kwh:,.0f} kWh   |   Change financial inputs in 1_Inputs sheet',
         fill_hex=_SUBHDR, align=_left(), font_size=9, color='FF444444')
    ws3.row_dimensions[r3].height = 18
    r3 += 2

    # helper for section headers in ws3
    def _sec3(title):
        nonlocal r3
        ws3.merge_cells(f'A{r3}:G{r3}')
        _put(ws3, r3, 1, f'  {title}', bold=True, fill_hex=_BLUE,
             align=_left(), font_size=10, color='FFFFFFFF')
        ws3.row_dimensions[r3].height = 20
        r3 += 1

    def _kpi3(label, val_or_fml, unit, num_fmt=None):
        nonlocal r3
        _put(ws3, r3, 1, label, fill_hex=_GRAY, border=True)
        c = ws3.cell(r3, 2, value=val_or_fml)
        c.font = _font(bold=True); c.fill = _fill(_GREEN)
        c.border = _border()
        if num_fmt: c.number_format = num_fmt
        c.alignment = _right()
        _put(ws3, r3, 3, unit, fill_hex=_WHITE, border=True, font_size=9, color='FF666666')
        r3 += 1

    # SYSTEM OVERVIEW
    _sec3('SYSTEM OVERVIEW')
    _kpi3('Installed capacity (DC)', f"='1_Inputs'!B{r_cap}", 'kWp DC', '0.00')
    _kpi3('Annual AC generation (Year 1)', f"='2_Yield'!C{ann_row}", 'kWh/yr', '#,##0')
    _kpi3('Daily average (Year 1)', f"='2_Yield'!C{ann_row}/365", 'kWh/day', '0.0')
    _kpi3('Specific yield (Year 1)', f"='2_Yield'!D{ann_row}", 'kWh/kWp/yr', '0')
    if irr_y:
        _kpi3('Performance ratio', f"=IFERROR('2_Yield'!C{ann_row}/({irr_y}*'1_Inputs'!B{r_cap}),0)", '%', '0.0%')
    _kpi3('Capacity factor', f"=IFERROR('2_Yield'!C{ann_row}/('1_Inputs'!B{r_cap}*8760),0)", '%', '0.0%')
    if peak_kw:
        _kpi3('Peak AC output', peak_kw, 'kW', '0.00')
    _kpi3('CO₂ offset (Year 1)', f"='2_Yield'!C{ann_row}*0.000475", 't CO₂/yr', '0.00')
    r3 += 1

    # MONTHLY TABLE (two columns of 6 months) linked to Sheet 2
    _sec3('MONTHLY AC GENERATION')
    for ci, h in enumerate(['Month', 'AC (kWh)', 'kWh/kWp', '', 'Month', 'AC (kWh)', 'kWh/kWp'], 1):
        if h:
            _put(ws3, r3, ci, h, bold=True, fill_hex=_BLUE,
                 align=_center(), border=True, color='FFFFFFFF')
    ws3.row_dimensions[r3].height = 20
    r3 += 1
    for mi in range(6):
        r2a = mon_start + mi
        r2b = mon_start + mi + 6
        for ci, (r2x, cols) in enumerate([(r2a, (1, 2, 3)), (r2b, (5, 6, 7))]):
            _put(ws3, r3, cols[0], f"='2_Yield'!A{r2x}", bold=True, fill_hex=_GRAY,
                 align=_center(), border=True)
            c = ws3.cell(r3, cols[1], value=f"='2_Yield'!C{r2x}")
            c.font = _font(); c.fill = _fill(_WHITE); c.border = _border()
            c.number_format = '#,##0'; c.alignment = _right()
            c = ws3.cell(r3, cols[2], value=f"='2_Yield'!D{r2x}")
            c.font = _font(); c.fill = _fill(_WHITE); c.border = _border()
            c.number_format = '0.0'; c.alignment = _right()
        r3 += 1
    # Annual row
    _put(ws3, r3, 1, 'Annual', bold=True, fill_hex=_LTBLUE, align=_center(), border=True)
    c = ws3.cell(r3, 2, value=f"='2_Yield'!C{ann_row}")
    c.font = _font(bold=True); c.fill = _fill(_LTBLUE); c.border = _border()
    c.number_format = '#,##0'; c.alignment = _right()
    c = ws3.cell(r3, 3, value=f"='2_Yield'!D{ann_row}")
    c.font = _font(bold=True); c.fill = _fill(_LTBLUE); c.border = _border()
    c.number_format = '0.0'; c.alignment = _right()
    r3 += 2

    # FINANCIAL MODEL (inputs linked from Sheet 1)
    _sec3('FINANCIAL MODEL INPUTS  (edit values in 1_Inputs sheet — formulas update automatically)')
    fin_link_rows = [
        ('Net investment',        f"='1_Inputs'!B{r_net_cost}", '$',        '#,##0'),
        ('Electricity tariff (Yr 1)', f"='1_Inputs'!B{r_tariff}",  '$/kWh',   '0.000'),
        ('Tariff escalation',     f"='1_Inputs'!B{r_escalate}", '%/yr',    '0.0%'),
        ('Module degradation',    f"='1_Inputs'!B{r_degrad}",   '%/yr',    '0.00%'),
        ('O&M cost',              f"='1_Inputs'!B{r_om}",       '$/kWp/yr','0.00'),
        ('Discount rate (WACC)',  f"='1_Inputs'!B{r_discount}", '%',        '0.00%'),
        ('Project lifetime',      f"='1_Inputs'!B{r_life}",     'years',    '0'),
    ]
    for label, fml, unit, nfmt in fin_link_rows:
        _put(ws3, r3, 1, label, fill_hex=_GRAY, border=True)
        c = ws3.cell(r3, 2, value=fml)
        c.font = _font(bold=True); c.fill = _fill(_YELL)
        c.border = _border(); c.number_format = nfmt; c.alignment = _right()
        _put(ws3, r3, 3, unit, fill_hex=_WHITE, border=True, font_size=9, color='FF666666')
        r3 += 1
    r3 += 1

    # YEAR-BY-YEAR CASHFLOW TABLE
    _sec3('YEAR-BY-YEAR CASHFLOW')
    cf_hdrs = ['Year', 'Generation\n(kWh)', 'Tariff\n($/kWh)', 'Revenue\n($)', 'O&M\n($)', 'Net CF\n($)', 'Cumulative\n($)']
    for ci, h in enumerate(cf_hdrs, 1):
        _put(ws3, r3, ci, h, bold=True, fill_hex=_BLUE, border=True,
             align=Alignment(horizontal='center', wrap_text=True, vertical='center'), color='FFFFFFFF')
    ws3.row_dimensions[r3].height = 30
    r3 += 1

    cf_start = r3
    # Year 0
    _put(ws3, r3, 1, 0, bold=True, fill_hex=_GRAY, align=_center(), border=True)
    for ci in [2, 3, 4, 5]:
        _put(ws3, r3, ci, '—', fill_hex=_WHITE, align=_center(), border=True, color='FF999999')
    c = ws3.cell(r3, 6, value=f"=-'1_Inputs'!B{r_net_cost}")
    c.font = _font(); c.fill = _fill(_WHITE); c.border = _border()
    c.number_format = '#,##0'; c.alignment = _right()
    c = ws3.cell(r3, 7, value=f'=F{r3}')
    c.font = _font(); c.fill = _fill(_WHITE); c.border = _border()
    c.number_format = '#,##0'; c.alignment = _right()
    r3 += 1

    # Years 1–N
    for y in range(1, f_life + 1):
        yr = r3
        rf = _ROW_ALT if y % 2 == 0 else _WHITE
        _put(ws3, r3, 1, y, bold=True, fill_hex=_GRAY, align=_center(), border=True)

        # Generation: base_kwh × (1 − degrad)^(y-1)
        gen_f   = f"=ROUND({annual_kwh}*(1-'1_Inputs'!B{r_degrad})^({y}-1),0)"
        tariff_f= f"='1_Inputs'!B{r_tariff}*(1+'1_Inputs'!B{r_escalate})^({y}-1)"
        rev_f   = f'=B{yr}*C{yr}'
        om_f    = f"='1_Inputs'!B{r_om}*'1_Inputs'!B{r_cap}*1.025^({y}-1)"
        net_f   = f'=D{yr}-E{yr}'
        cum_f   = f'=G{yr-1}+F{yr}'

        for ci, (fml, nfmt) in enumerate(
                [(gen_f, '#,##0'), (tariff_f, '0.000'), (rev_f, '#,##0'),
                 (om_f, '#,##0'), (net_f, '#,##0'), (cum_f, '#,##0')], 2):
            c = ws3.cell(yr, ci, value=fml)
            c.font = _font(); c.fill = _fill(rf)
            c.border = _border(); c.number_format = nfmt; c.alignment = _right()
        r3 += 1

    cf_end = r3 - 1
    r3 += 1

    # KEY FINANCIAL METRICS
    _sec3('KEY FINANCIAL METRICS')

    cf_y1_to_n = f'F{cf_start+1}:F{cf_end}'   # net CF years 1..N
    cf_all     = f'F{cf_start}:F{cf_end}'       # net CF year 0..N
    gen_range  = f'B{cf_start+1}:B{cf_end}'    # generation kWh years 1..N
    om_range   = f'E{cf_start+1}:E{cf_end}'    # O&M years 1..N

    npv_f    = f"=IFERROR(NPV('1_Inputs'!B{r_discount},{cf_y1_to_n})+F{cf_start},\"—\")"
    irr_f    = f"=IFERROR(IRR({cf_all}),\"—\")"
    payback_f= f"=IFERROR(-F{cf_start}/F{cf_start+1},\"—\")"
    lcoe_f   = (f"=IFERROR((-F{cf_start}+NPV('1_Inputs'!B{r_discount},{om_range}))"
                f"/NPV('1_Inputs'!B{r_discount},{gen_range}),\"—\")")

    metrics = [
        ('Net Present Value (NPV)',               npv_f,     '$',     '#,##0'),
        ('Internal Rate of Return (IRR)',         irr_f,     '%',     '0.0%'),
        ('Simple payback period',                 payback_f, 'years', '0.0'),
        ('LCOE — Levelized Cost of Energy',       lcoe_f,    '$/kWh', '0.000'),
    ]
    for label, fml, unit, nfmt in metrics:
        _put(ws3, r3, 1, label, fill_hex=_GRAY, border=True)
        c = ws3.cell(r3, 2, value=fml)
        c.font = _font(bold=True); c.fill = _fill(_GREEN)
        c.border = _border(); c.number_format = nfmt; c.alignment = _right()
        _put(ws3, r3, 3, unit, fill_hex=_WHITE, border=True, font_size=9, color='FF666666')
        r3 += 1

    # Note on LCOE formula
    ws3.merge_cells(f'A{r3}:C{r3}')
    _put(ws3, r3, 1,
         'LCOE = (net investment + PV of O&M) / PV of energy  •  NPV uses IRR function from Excel',
         fill_hex=_SUBHDR, align=_left(), font_size=8, color='FF777777')
    r3 += 2

    # BAR CHART — monthly AC energy
    chart = BarChart()
    chart.type    = 'col'
    chart.title   = 'Monthly AC Generation (kWh)'
    chart.style   = 10
    chart.y_axis.title = 'AC Energy (kWh)'
    chart.x_axis.title = 'Month'
    chart.height  = 12
    chart.width   = 22

    data_ref = Reference(ws2, min_col=3, max_col=3, min_row=mon_start, max_row=mon_end)
    cats_ref = Reference(ws2, min_col=1, max_col=1, min_row=mon_start, max_row=mon_end)
    chart.add_data(data_ref, titles_from_data=False)
    chart.set_categories(cats_ref)
    if chart.series:
        chart.series[0].graphicalProperties.solidFill = '2B5BA8'
    ws3.add_chart(chart, 'E4')

    # Done — serialise
    buf = BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf
