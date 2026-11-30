#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""密码散列。"""
import hashlib
import os


def hash_password(password, salt=None):
    salt = salt or os.urandom(16).hex()
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), 200000).hex()
    return salt, digest
