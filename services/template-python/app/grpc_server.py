"""gRPC server bootstrapper for DriveMind AI Python ML services."""
from concurrent import futures
import logging
import grpc

logger = logging.getLogger("drivemind.grpc")


def create_grpc_server(port: int = 50051, max_workers: int = 10) -> grpc.Server:
    """Create a configured gRPC server instance ready for service registration."""
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=max_workers))
    server.add_insecure_port(f"[::]:{port}")
    return server

