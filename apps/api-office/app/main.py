from app.routers import powerpoint, word
from filekit_common import create_app, create_handler

app = create_app("api-office", "Filekit office document service")
app.include_router(word.router)
app.include_router(powerpoint.router)

handler = create_handler(app)
