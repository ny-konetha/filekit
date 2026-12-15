"""Add or remove PDF passwords.

Protect: AES-256 encryption with a password to open the file, and optional
restrictions (printing, copying, editing) enforced by an owner password that
only Filekit ever sees, and immediately forgets.

Unlock: remove the password and restrictions. Needs the password to open the
file if it has one; a file with only restrictions (no password to open it)
can be unlocked without one. Passwords are never guessed or cracked.

Passwords are used in memory only and never logged.
"""

import io
import secrets
from dataclasses import dataclass

import pikepdf

from app.pdf_tools import MAX_RESULT_BYTES, PdfToolError

MAX_PASSWORD_LENGTH = 128


@dataclass(frozen=True)
class Restrictions:
  print: bool = True
  copy: bool = True
  edit: bool = True


def _open(data: bytes, password: str = "") -> pikepdf.Pdf:
  try:
    return pikepdf.open(io.BytesIO(data), password=password)
  except pikepdf.PasswordError as exc:
    if password:
      raise PdfToolError("That password isn't right. Check it and try again.") from exc
    raise PdfToolError("This PDF needs a password to open. Enter it to unlock the file.") from exc
  except Exception as exc:
    raise PdfToolError("Could not read this PDF. Is it a valid PDF?") from exc


def _save(pdf: pikepdf.Pdf, encryption: pikepdf.Encryption | bool) -> bytes:
  buffer = io.BytesIO()
  pdf.save(buffer, encryption=encryption, object_stream_mode=pikepdf.ObjectStreamMode.generate)
  data = buffer.getvalue()
  if len(data) > MAX_RESULT_BYTES:
    raise PdfToolError("The result is too large to download. Try compressing the PDF first.")
  return data


def protect_pdf(data: bytes, password: str, allow: Restrictions) -> bytes:
  if not password:
    raise PdfToolError("Enter a password")
  if len(password) > MAX_PASSWORD_LENGTH:
    raise PdfToolError(f"The password is too long (at most {MAX_PASSWORD_LENGTH} characters)")

  try:
    pdf = pikepdf.open(io.BytesIO(data))
  except pikepdf.PasswordError as exc:
    raise PdfToolError("This PDF already has a password. Unlock it first, then protect it again.") from exc
  except Exception as exc:
    raise PdfToolError("Could not read this PDF. Is it a valid PDF?") from exc

  with pdf:
    permissions = pikepdf.Permissions(
        print_lowres=allow.print,
        print_highres=allow.print,
        extract=allow.copy,
        accessibility=True,  # screen readers keep working whatever is chosen
        modify_annotation=allow.edit,
        modify_assembly=allow.edit,
        modify_form=allow.edit,
        modify_other=allow.edit,
    )
    restricted = not (allow.print and allow.copy and allow.edit)
    # Without restrictions the owner password is the same as the user's:
    # whoever can open the file can also change its security
    owner = secrets.token_urlsafe(32) if restricted else password
    return _save(pdf, pikepdf.Encryption(user=password, owner=owner, R=6, allow=permissions))


def unlock_pdf(data: bytes, password: str = "") -> bytes:
  if len(password) > MAX_PASSWORD_LENGTH:
    raise PdfToolError("That password isn't right. Check it and try again.")
  with _open(data, password) as pdf:
    if not pdf.is_encrypted:
      raise PdfToolError("This PDF isn't protected: it has no password or restrictions to remove.")
    return _save(pdf, encryption=False)
