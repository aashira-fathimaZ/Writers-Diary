from app.core.security import (
    hash_password,
    verify_password,
    generate_session_token,
    hash_session_token,
)


def test_password_hashing():

    password = "TestPassword123!"

    hashed = hash_password(password)

    assert hashed != password
    assert hashed.startswith("$argon2id$")


def test_correct_password():

    password = "TestPassword123!"

    hashed = hash_password(password)

    assert verify_password(password, hashed)


def test_incorrect_password():

    hashed = hash_password("CorrectPassword")

    assert not verify_password(
        "WrongPassword",
        hashed
    )


def test_missing_password_hash():

    assert not verify_password("password", None)


def test_password_salts():

    first = hash_password("SamePassword")
    second = hash_password("SamePassword")

    assert first != second


def test_unique_session_tokens():

    first = generate_session_token()
    second = generate_session_token()

    assert first != second


def test_session_token_hash():

    token = generate_session_token()
    hashed = hash_session_token(token)

    assert hashed != token
    assert len(hashed) == 64
    assert hashed == hash_session_token(token)