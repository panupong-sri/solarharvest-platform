import os
from flask import Flask
from flask_cors import CORS

from app.config import config


def create_app(env=None):
    if env is None:
        env = os.environ.get('FLASK_ENV', 'default')

    app = Flask(__name__)
    app.config.from_object(config.get(env, config['default']))
    CORS(app, origins=app.config['CORS_ORIGINS'])

    from app.api import register_blueprints
    register_blueprints(app)
    return app
