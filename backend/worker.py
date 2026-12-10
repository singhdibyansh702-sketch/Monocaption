import asyncio
import signal
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.db.database import engine
from app.db.models import Base
from app.services.jobs import worker_loop


async def main() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    stop_event = asyncio.Event()

    def _handle_sig(*_args):
        stop_event.set()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            signal.signal(sig, _handle_sig)
        except Exception:
            pass

    print("MonoCaption Studio background worker started.")
    await worker_loop(stop_event, poll_interval=1.0)
    print("MonoCaption Studio background worker stopped.")


if __name__ == "__main__":
    asyncio.run(main())
