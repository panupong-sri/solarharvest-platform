from . import main, simulation, equipment, export


def register_blueprints(app):
    for bp_module in (main, simulation, equipment, export):
        app.register_blueprint(bp_module.bp)
