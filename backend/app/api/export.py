import json
from datetime import date as _today_date
from flask import Blueprint, request, jsonify, send_file, current_app

from app.utils.excel_export import build_excel_report

bp = Blueprint('export', __name__)


@bp.route('/export/excel', methods=['POST'])
def export_excel():
    try:
        data  = request.get_json(force=True)
        buf   = build_excel_report(data)
        fname = f"solar_pv_report_{_today_date.today().isoformat()}.xlsx"
        return send_file(buf, as_attachment=True, download_name=fname,
                         mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@bp.route('/presets/inverters', methods=['GET'])
def get_presets():
    try:
        with open(current_app.config['PRESETS_FILE'], 'r') as f:
            data = json.load(f)
        return jsonify(data)
    except FileNotFoundError:
        return jsonify({'version': 1, 'presets': []})
    except Exception as e:
        return jsonify({'error': str(e)}), 500
