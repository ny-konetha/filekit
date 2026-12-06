from app.routers import image, pdf
from filekit_common import create_app, create_handler

app = create_app("api-convert", "Filekit conversion service")
app.include_router(image.router)
app.include_router(pdf.router)

handler = create_handler(app)
