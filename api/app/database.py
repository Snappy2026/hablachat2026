from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import NullPool
from app.config import settings

import os


db_url = settings.DATABASE_URL
if os.environ.get("VERCEL") == "1" and "sqlite" in db_url:
    db_url = "sqlite:////tmp/massage_bot_v2.db"

# Use pg8000 (pure python driver) for Vercel Serverless safety
if db_url.startswith("postgres://") or db_url.startswith("postgresql://"):
    db_url = db_url.replace("postgres://", "postgresql+pg8000://", 1)
    db_url = db_url.replace("postgresql://", "postgresql+pg8000://", 1)
    # Supabase session pooler (5432) caps ~15 clients and breaks under serverless.
    # Prefer transaction mode (6543) so each request borrows briefly.
    if "pooler.supabase.com" in db_url and ":5432/" in db_url:
        db_url = db_url.replace(":5432/", ":6543/", 1)

connect_args = {"check_same_thread": False} if "sqlite" in db_url else {}
engine_kwargs = {"connect_args": connect_args, "echo": False}
if "postgresql" in db_url and os.environ.get("VERCEL") == "1":
    # Don't hold a pool across frozen serverless instances.
    engine_kwargs["poolclass"] = NullPool

engine = create_engine(db_url, **engine_kwargs)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()
_tables_initialized = False
_columns_ready = False


def ensure_columns():
    """Add columns that create_all will not attach to tables that already exist."""
    global _columns_ready
    if _columns_ready:
        return
    from sqlalchemy import inspect, text
    try:
        insp = inspect(engine)
        names = set(insp.get_table_names())
    except Exception as e:
        print("DB inspect warning:", e)
        return
    statements = []
    if "clients" in names:
        cols = {c["name"] for c in insp.get_columns("clients")}
        if "plan_type" not in cols:
            statements.append("ALTER TABLE clients ADD COLUMN plan_type VARCHAR(40)")
        time_type = "TIMESTAMP" if engine.dialect.name.startswith("postgres") else "DATETIME"
        if "trial_ends_at" not in cols:
            statements.append(f"ALTER TABLE clients ADD COLUMN trial_ends_at {time_type}")
        if "paid_at" not in cols:
            statements.append(f"ALTER TABLE clients ADD COLUMN paid_at {time_type}")
        if "affiliate_code" not in cols:
            statements.append("ALTER TABLE clients ADD COLUMN affiliate_code VARCHAR(40)")
    if "sessions" in names:
        cols = {c["name"] for c in insp.get_columns("sessions")}
        if "owner_client_id" not in cols:
            statements.append("ALTER TABLE sessions ADD COLUMN owner_client_id INTEGER")
        if "owner_line" not in cols:
            statements.append("ALTER TABLE sessions ADD COLUMN owner_line VARCHAR(50)")
        if "safety_report" not in cols:
            statements.append("ALTER TABLE sessions ADD COLUMN safety_report TEXT")
    try:
        if statements:
            with engine.begin() as conn:
                for sql in statements:
                    conn.execute(text(sql))
        # Unique inbound/outbound provider ids — stops duplicate auto-replies on webhook retry races.
        if "messages" in names and engine.dialect.name.startswith("postgres"):
            with engine.begin() as conn:
                conn.execute(text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS ux_messages_twilio_sid "
                    "ON messages (twilio_sid) WHERE twilio_sid IS NOT NULL AND twilio_sid <> ''"
                ))
        _columns_ready = True
    except Exception as e:
        msg = str(e).lower()
        if "duplicate" in msg or "already exists" in msg:
            _columns_ready = True
        else:
            print("DB column warning:", e)

def get_db():
    global _tables_initialized
    if not _tables_initialized:
        try:
            Base.metadata.create_all(bind=engine)
            _tables_initialized = True
        except Exception as e:
            print("DB table creation warning:", e)
    ensure_columns()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
