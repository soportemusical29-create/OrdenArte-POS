from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = (
        "mssql+pyodbc://localhost\\SQLEXPRESS/SOFT_RESTAURANT_POS"
        "?driver=ODBC+Driver+11+for+SQL+Server&trusted_connection=yes"
    )
    SECRET_KEY: str = "cambia_esta_clave_secreta"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480

    class Config:
        env_file = ".env"


settings = Settings()
