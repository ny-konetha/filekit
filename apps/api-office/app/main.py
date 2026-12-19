from app.routers import word
from filekit_common import create_app, create_handler

app = create_app("api-office", "Filekit office document service")
app.include_router(word.router)

handler = create_handler(app)
