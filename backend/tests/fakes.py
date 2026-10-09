"""Подделки внешних сервисов для тестов."""

from __future__ import annotations

import hashlib
import io
import zipfile


def make_wheel(package: str, version: str, extra: dict[str, str] | None = None) -> bytes:
    module = package.replace("-", "_")
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr(f"{module}/__init__.py", f"__version__ = '{version}'\n")
        archive.writestr(
            f"{module}-{version}.dist-info/METADATA",
            f"Metadata-Version: 2.1\nName: {package}\nVersion: {version}\n",
        )
        for name, text in (extra or {}).items():
            archive.writestr(name, text)
    return buffer.getvalue()


class FakePyPI:
    """Отвечает как JSON API PyPI по заранее заданным колёсам."""

    def __init__(self, releases: dict[str, dict[str, bytes]]) -> None:
        self.releases = releases
        self.corrupt = False

    def fetch_json(self, url: str) -> dict:
        name = url.split("/pypi/")[1].split("/")[0]
        files = {}
        for version, blob in self.releases[name].items():
            files[version] = [{
                "filename": f"{name.replace('-', '_')}-{version}-py3-none-any.whl",
                "url": f"https://files.example/{name}/{version}",
                "digests": {"sha256": hashlib.sha256(blob).hexdigest()},
                "yanked": False,
            }]
        return {"info": {"name": name}, "releases": files}

    def fetch_bytes(self, url: str) -> bytes:
        name, version = url.rsplit("/", 2)[-2:]
        blob = self.releases[name][version]
        return blob + b"tampered" if self.corrupt else blob
