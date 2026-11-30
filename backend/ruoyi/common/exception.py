#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""业务异常（对应若依 common.exception）。"""


class ApiError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status
