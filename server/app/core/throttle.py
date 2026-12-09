from collections import OrderedDict
from time import monotonic

from fastapi import HTTPException, Request


windows = OrderedDict()

LIMIT = 30
SECONDS = 60


async def throttle(request: Request):

    client_ip = (
        request.client.host
        if request.client
        else "unknown"
    )

    key = (client_ip, request.url.path)

    now = monotonic()

    start, count = windows.get(key, (now, 0))

    if now - start >= SECONDS:
        start, count = now, 0

    if count >= LIMIT:

        retry_after = int(
            SECONDS - now + start
        ) + 1

        raise HTTPException(
            status_code=429,
            detail="Try again later.",
            headers={
                "Retry-After": str(retry_after)
            }
        )

    windows[key] = (start, count + 1)

    windows.move_to_end(key)

    if len(windows) > 10000:
        windows.popitem(last=False)