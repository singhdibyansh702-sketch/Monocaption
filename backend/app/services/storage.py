from pathlib import Path
from typing import Optional
from urllib.parse import urlencode

import boto3
from botocore.client import Config

from app.core.config import get_settings
from app.core.security import sign_storage_token, verify_storage_token


class StorageService:
    """Modular object storage adapter supporting private local storage and S3/Cloudflare R2."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self._s3_client = None

    @property
    def is_s3(self) -> bool:
        return self.settings.STORAGE_PROVIDER.lower() == "s3" and bool(self.settings.S3_BUCKET)

    def _get_s3(self):
        if self._s3_client is None:
            self._s3_client = boto3.client(
                "s3",
                endpoint_url=self.settings.S3_ENDPOINT_URL or None,
                aws_access_key_id=self.settings.S3_ACCESS_KEY_ID or None,
                aws_secret_access_key=self.settings.S3_SECRET_ACCESS_KEY or None,
                region_name=self.settings.S3_REGION or "auto",
                config=Config(signature_version="s3v4"),
            )
        return self._s3_client

    def local_path_for_key(self, storage_key: str) -> Path:
        safe_rel = Path(*[p for p in storage_key.replace("\\", "/").split("/") if p not in ("", ".", "..")])
        target = self.settings.storage_root / safe_rel
        target.parent.mkdir(parents=True, exist_ok=True)
        return target

    def save_bytes(self, storage_key: str, data: bytes, content_type: str = "application/octet-stream") -> None:
        if self.is_s3:
            self._get_s3().put_object(
                Bucket=self.settings.S3_BUCKET,
                Key=storage_key,
                Body=data,
                ContentType=content_type,
            )
        else:
            path = self.local_path_for_key(storage_key)
            path.write_bytes(data)

    def save_file(self, storage_key: str, local_file: Path, content_type: str = "application/octet-stream") -> None:
        if self.is_s3:
            self._get_s3().upload_file(
                str(local_file),
                self.settings.S3_BUCKET,
                storage_key,
                ExtraArgs={"ContentType": content_type},
            )
        else:
            dest = self.local_path_for_key(storage_key)
            if dest.resolve() != local_file.resolve():
                dest.write_bytes(local_file.read_bytes())

    def download_to_local(self, storage_key: str, destination: Path) -> Path:
        if self.is_s3:
            destination.parent.mkdir(parents=True, exist_ok=True)
            self._get_s3().download_file(self.settings.S3_BUCKET, storage_key, str(destination))
            return destination
        path = self.local_path_for_key(storage_key)
        if not path.exists():
            raise FileNotFoundError(f"Storage key not found: {storage_key}")
        if destination.resolve() != path.resolve():
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(path.read_bytes())
        return destination

    def get_readable_local_path(self, storage_key: str) -> Optional[Path]:
        if self.is_s3:
            return None
        path = self.local_path_for_key(storage_key)
        return path if path.exists() else None

    def delete_key(self, storage_key: Optional[str]) -> None:
        if not storage_key:
            return
        if self.is_s3:
            try:
                self._get_s3().delete_object(Bucket=self.settings.S3_BUCKET, Key=storage_key)
            except Exception:
                pass
        else:
            path = self.local_path_for_key(storage_key)
            if path.exists():
                path.unlink(missing_ok=True)

    def create_signed_download_url(
        self,
        storage_key: str,
        user_id: str,
        expires_in: int = 3600,
        filename: Optional[str] = None,
    ) -> str:
        if self.is_s3:
            params = {"Bucket": self.settings.S3_BUCKET, "Key": storage_key}
            if filename:
                params["ResponseContentDisposition"] = f'attachment; filename="{filename}"'
            return self._get_s3().generate_presigned_url("get_object", Params=params, ExpiresIn=expires_in)

        tok = sign_storage_token(storage_key, "download", user_id, expires_in=expires_in)
        query = {
            "key": storage_key,
            "uid": user_id,
            "exp": tok["exp"],
            "sig": tok["sig"],
        }
        if filename:
            query["filename"] = filename
        return f"/api/storage/signed-download?{urlencode(query)}"

    def verify_signed_download(self, storage_key: str, user_id: str, exp: int, sig: str) -> bool:
        return verify_storage_token(storage_key, "download", user_id, exp, sig)


storage_service = StorageService()
