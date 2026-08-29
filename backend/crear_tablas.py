from app.database.session import Base, engine
import app.models  # noqa: F401

Base.metadata.create_all(bind=engine)
print("Tablas creadas correctamente")
