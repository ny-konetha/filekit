import io

import pikepdf
import pytest

from tests.conftest import make_pdf, pdf_file


def protect(client, data, password="hunter2", **allow):
  return client.post("/pdf/protect", files=[pdf_file(data)], data={"password": password, **allow})


def unlock(client, data, password=None):
  return client.post("/pdf/unlock", files=[pdf_file(data)], data={"password": password} if password is not None else {})


def test_protect_needs_the_password(client):
  response = protect(client, make_pdf())
  assert response.status_code == 200
  with pytest.raises(pikepdf.PasswordError):
    pikepdf.open(io.BytesIO(response.content))
  with pikepdf.open(io.BytesIO(response.content), password="hunter2") as pdf:
    assert pdf.encryption.R == 6  # AES-256
    assert pdf.allow.print_highres and pdf.allow.extract


def test_protect_with_restrictions(client):
  response = protect(client, make_pdf(), password="pw", allow_print="false", allow_copy="false", allow_edit="false")
  with pikepdf.open(io.BytesIO(response.content), password="pw") as pdf:
    assert not pdf.allow.print_highres
    assert not pdf.allow.extract
    assert not pdf.allow.modify_other
    assert pdf.allow.accessibility  # screen readers keep working


def test_protect_errors(client):
  protected = protect(client, make_pdf()).content
  assert protect(client, protected).status_code == 400  # already has a password
  assert protect(client, make_pdf(), password="").status_code == 422


def test_unlock(client):
  protected = protect(client, make_pdf()).content
  assert "isn't right" in unlock(client, protected, "nope").json()["detail"]
  assert "needs a password" in unlock(client, protected).json()["detail"]
  response = unlock(client, protected, "hunter2")
  assert response.status_code == 200
  assert not pikepdf.open(io.BytesIO(response.content)).is_encrypted


def test_unlock_restrictions_without_a_password(client):
  restricted = make_pdf(encryption=pikepdf.Encryption(user="", owner="secret", allow=pikepdf.Permissions(extract=False)))
  response = unlock(client, restricted)
  assert response.status_code == 200
  assert not pikepdf.open(io.BytesIO(response.content)).is_encrypted


def test_unlock_errors(client):
  assert "isn't protected" in unlock(client, make_pdf()).json()["detail"]
  assert unlock(client, b"%PDF garbage").status_code == 400
