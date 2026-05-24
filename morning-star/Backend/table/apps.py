from django.apps import AppConfig


class TableConfig(AppConfig):
    name = 'table'

    def ready(self):
        import table.handlers  # noqa: F401
