"""
Rendrift Thumbnail Worker (Python + OpenCV Sidecar)
Main application runner.
"""

import signal
import sys
import logging

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)

logger = logging.getLogger("rendrift-thumbnails")

from .worker import ThumbnailWorker


def main():
    logger.info("==========================================")
    logger.info(" Rendrift Thumbnail AI Sidecar Worker")
    logger.info("==========================================")

    worker = ThumbnailWorker()

    def handle_signal(sig, frame):
        logger.info(f"Received signal {sig}. Initiating graceful shutdown...")
        worker.stop()
        sys.exit(0)

    signal.signal(signal.SIGINT, handle_signal)
    signal.signal(signal.SIGTERM, handle_signal)

    try:
        worker.run()
    except Exception as e:
        logger.critical(f"Unhandled exception in thumbnail worker: {e}", exc_info=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
