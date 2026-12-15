import io
import zipfile

import pikepdf
import pytest

from tests.conftest import make_pdf, pdf_file, widths


def merge(client, *files):
  return client.post("/pdf/merge", files=[pdf_file(data, name, "files") for name, data in files])


def test_merge_keeps_order(client):
  response = merge(client, ("a.pdf", make_pdf(2, 100)), ("b.pdf", make_pdf(3, 500)))
  assert response.status_code == 200
  assert response.headers["content-type"] == "application/pdf"
  assert "merged.pdf" in response.headers["content-disposition"]
  assert widths(response.content) == [100, 101, 500, 501, 502]


@pytest.mark.parametrize("files", [
    [("a.pdf", make_pdf())],  # only one
    [("a.pdf", make_pdf()), ("locked.pdf", make_pdf(encryption=pikepdf.Encryption(user="pw", owner="pw")))],
    [("a.pdf", make_pdf()), ("bad.pdf", b"%PDF-1.4 garbage")],
])
def test_merge_errors(client, files):
  response = merge(client, *files)
  assert response.status_code == 400
  assert isinstance(response.json()["detail"], str)


def test_merge_rejects_other_files(client):
  response = client.post("/pdf/merge", files=[("files", ("x.png", b"x", "image/png"))] * 2)
  assert response.status_code == 400


def split(client, mode, ranges="", pages=12):
  return client.post("/pdf/split", files=[pdf_file(make_pdf(pages, 100), "Report.pdf")], data={"mode": mode, "ranges": ranges})


def test_split_every_page(client):
  response = split(client, "each")
  assert response.status_code == 200
  names = zipfile.ZipFile(io.BytesIO(response.content)).namelist()
  assert len(names) == 12


def test_split_ranges(client):
  response = split(client, "ranges", "1-3, 5,10-")
  archive = zipfile.ZipFile(io.BytesIO(response.content))
  assert [widths(archive.read(name)) for name in archive.namelist()] == [[100, 101, 102], [104], [109, 110, 111]]


def test_extract_pages(client):
  response = split(client, "extract", "2, 4–5, 12")  # en dash too
  assert response.headers["content-type"] == "application/pdf"
  assert widths(response.content) == [101, 103, 104, 111]


@pytest.mark.parametrize(("mode", "ranges"), [("ranges", ""), ("ranges", "1-20"), ("ranges", "abc"), ("extract", "5-2"), ("ranges", "0")])
def test_split_errors(client, mode, ranges):
  assert split(client, mode, ranges).status_code == 400


def test_split_one_page_pdf(client):
  assert split(client, "each", pages=1).status_code == 400


def test_extract_text(client):
  response = client.post("/pdf/extract-text", files=[pdf_file(make_pdf(text="Hello Filekit"))])
  assert response.status_code == 200
  body = response.json()
  assert body["has_selectable_text"]
  assert "Hello Filekit" in body["text"]
