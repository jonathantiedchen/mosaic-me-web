"""Upload and mosaic generation API endpoint."""
from fastapi import APIRouter, File, UploadFile, Form, HTTPException, Request, Depends
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.ext.asyncio import AsyncSession
from pathlib import Path
import base64
import io
from typing import Literal
import logging

from ..services.mosaic_generator import MosaicGenerator
from ..services.color_matcher import ColorMatcher
from ..services.export_service import ExportService
from ..services.analytics import analytics_service
from ..services.turnstile import require_turnstile
from ..config import config
from ..db.database import get_db
from PIL import Image

router = APIRouter()
logger = logging.getLogger(__name__)

# Load color palettes
color_matchers = {}
for palette_file in config.PALETTES_DIR.glob('*.json'):
    palette_type = palette_file.stem
    color_matchers[palette_type] = ColorMatcher(palette_file)

ALLOWED_BASEPLATE_SIZES = (32, 48, 64, 96, 128)

# Backstop for any other Pillow use; process_image enforces the exact cap
Image.MAX_IMAGE_PIXELS = config.MAX_IMAGE_PIXELS


def _generate_mosaic(contents: bytes, baseplate_size: int, piece_type: str) -> dict:
    """Decode, color-match and render the preview (CPU-bound, so run off the event loop)."""
    generator = MosaicGenerator(color_matchers[piece_type])
    mosaic_data = generator.create_mosaic_data(io.BytesIO(contents), baseplate_size, piece_type, "")

    preview_bytes = ExportService().generate_mosaic_png(mosaic_data['grid'])
    preview_base64 = base64.b64encode(preview_bytes).decode('utf-8')
    mosaic_data['previewUrl'] = f"data:image/png;base64,{preview_base64}"
    return mosaic_data


@router.post('/upload')
async def upload_image(
    request: Request,
    file: UploadFile = File(...),
    baseplateSize: int = Form(...),
    pieceType: Literal['round', 'square'] = Form(...),
    db: AsyncSession = Depends(get_db),
    _bot_check: None = Depends(require_turnstile("upload")),
):
    """
    Upload an image and generate a mosaic.

    Args:
        file: Image file (JPEG, PNG, WebP)
        baseplateSize: Size of the baseplate (32, 48, 64, 96, or 128)
        pieceType: Type of pieces ('round' or 'square')

    Returns:
        Generated mosaic data with session ID
    """
    # Validate file type
    if not file.content_type or not file.content_type.startswith('image/'):
        raise HTTPException(
            status_code=400,
            detail={
                'code': 'INVALID_FILE_TYPE',
                'message': 'File must be an image (JPEG, PNG, or WebP)'
            }
        )

    # Validate file extension
    file_ext = Path(file.filename or '').suffix.lower().lstrip('.')
    if file_ext not in config.ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail={
                'code': 'INVALID_FILE_TYPE',
                'message': f'Supported formats: {", ".join(config.ALLOWED_EXTENSIONS)}'
            }
        )

    # Validate baseplate size
    if baseplateSize not in ALLOWED_BASEPLATE_SIZES:
        raise HTTPException(
            status_code=400,
            detail={
                'code': 'INVALID_BASEPLATE_SIZE',
                'message': 'Baseplate size must be 32, 48, 64, 96, or 128'
            }
        )

    # Validate piece type
    if pieceType not in color_matchers:
        raise HTTPException(
            status_code=400,
            detail={
                'code': 'INVALID_PIECE_TYPE',
                'message': f'Piece type must be one of: {", ".join(color_matchers.keys())}'
            }
        )

    # Enforce the size limit server-side; never trust the client's check
    contents = await file.read(config.MAX_FILE_SIZE + 1)
    if len(contents) > config.MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail={
                'code': 'FILE_TOO_LARGE',
                'message': f'File must be smaller than {config.MAX_FILE_SIZE // (1024 * 1024)}MB'
            }
        )

    # Processed in memory: serverless functions have no writable disk to rely on
    try:
        mosaic_data = await run_in_threadpool(_generate_mosaic, contents, baseplateSize, pieceType)

        # Track analytics event
        if config.ANALYTICS_ENABLED:
            try:
                visitor_hash = getattr(request.state, 'visitor_hash', 'unknown')
                await analytics_service.track_event(
                    db=db,
                    event_type="mosaic_created",
                    visitor_hash=visitor_hash,
                    session_id=mosaic_data['sessionId'],
                    baseplate_size=baseplateSize,
                    piece_type=pieceType
                )
            except Exception as e:
                # Log error but don't fail the request
                logger.error(f"Error tracking mosaic creation analytics: {e}")

        return {
            'success': True,
            'data': {
                'sessionId': mosaic_data['sessionId'],
                'mosaic': mosaic_data
            }
        }

    except (Image.DecompressionBombError, Image.UnidentifiedImageError):
        raise HTTPException(
            status_code=400,
            detail={
                'code': 'INVALID_IMAGE',
                'message': 'The file could not be read as an image, or its dimensions are too large'
            }
        )
    except Exception:
        logger.exception("Mosaic generation failed")
        raise HTTPException(
            status_code=500,
            detail={
                'code': 'MOSAIC_GENERATION_FAILED',
                'message': 'Failed to generate mosaic'
            }
        )
