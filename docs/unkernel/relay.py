#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = ["websockets==16.0"]
# ///
"""Loopback-only Wisp v1 TCP relay for the Orbit preview."""
import argparse
import asyncio
import struct
from contextlib import suppress
from urllib.parse import urlsplit

from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed

CONNECT, DATA, CONTINUE, CLOSE = 1, 2, 3, 4
HEADER = struct.Struct("<BI")
WINDOW = struct.pack("<I", 16)


def endpoint(value):
    try:
        url = urlsplit("//" + value)
        if url.hostname and url.port and not any(
            (url.username, url.password, url.path, url.query, url.fragment)
        ):
            return url.hostname, url.port
    except ValueError:
        pass
    raise argparse.ArgumentTypeError("use a hostname and port such as meet.example.org:443")


async def relay(peer, destinations):
    tasks = {}
    pending = {}

    async def send(kind, stream, data=b""):
        await peer.send(HEADER.pack(kind, stream) + data)

    async def forward(stream, target, incoming):
        writer = None
        try:
            reader, writer = await asyncio.wait_for(asyncio.open_connection(*target), 8)

            async def upstream():
                while data := await reader.read(65536):
                    await send(DATA, stream, data)

            async def downstream():
                while True:
                    writer.write(await incoming.get())
                    await writer.drain()
                    await send(CONTINUE, stream, struct.pack("<I", 16 - incoming.qsize()))

            workers = [asyncio.create_task(upstream()), asyncio.create_task(downstream())]
            try:
                done, _ = await asyncio.wait(workers, return_when=asyncio.FIRST_COMPLETED)
                for task in done:
                    task.result()
                await send(CLOSE, stream, b"\x02")
            finally:
                for task in workers:
                    task.cancel()
                await asyncio.gather(*workers, return_exceptions=True)
        except (OSError, TimeoutError):
            with suppress(ConnectionClosed):
                await send(CLOSE, stream, b"\x03")
        except ConnectionClosed:
            pass
        finally:
            pending.pop(stream, None)
            if writer:
                writer.close()
                with suppress(OSError, TimeoutError):
                    await asyncio.wait_for(writer.wait_closed(), 1)
            tasks.pop(stream, None)

    await send(CONTINUE, 0, WINDOW)
    try:
        async for message in peer:
            if not isinstance(message, bytes) or len(message) < HEADER.size:
                await peer.close(1002, "Expected a Wisp frame")
                break
            kind, stream = HEADER.unpack_from(message)
            data = message[HEADER.size:]
            if kind == CONNECT:
                if not stream or stream in tasks:
                    continue
                if len(data) < 4 or data[0] != 1:
                    await send(CLOSE, stream, b"\x41")
                    continue
                port = int.from_bytes(data[1:3], "little")
                target = (data[3:].decode("ascii", errors="replace").lower(), port)
                if target not in destinations or len(tasks) >= 32:
                    await send(CLOSE, stream, b"\x42")
                    continue
                incoming = pending[stream] = asyncio.Queue(maxsize=16)
                tasks[stream] = asyncio.create_task(forward(stream, target, incoming))
            elif kind == DATA and stream in pending:
                if pending[stream].full():
                    tasks[stream].cancel()
                    await send(CLOSE, stream, b"\x03")
                    continue
                pending[stream].put_nowait(data)
            elif kind == CLOSE and stream in tasks:
                tasks[stream].cancel()
    finally:
        remaining = tuple(tasks.values())
        for task in remaining:
            task.cancel()
        await asyncio.gather(*remaining, return_exceptions=True)


async def main(args):
    async def handle(peer):
        await relay(peer, set(args.destinations))

    async with serve(handle, "127.0.0.1", args.port, origins=[args.origin], max_size=131072):
        print(f"Orbit Wisp relay listening on ws://127.0.0.1:{args.port}/", flush=True)
        await asyncio.Future()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destinations", nargs="+", type=endpoint)
    parser.add_argument("--port", type=int, default=8788)
    parser.add_argument("--origin", default="https://orbit.vinnymac.dev", help="page origin")
    try:
        asyncio.run(main(parser.parse_args()))
    except KeyboardInterrupt:
        pass
