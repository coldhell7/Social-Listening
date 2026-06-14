from __future__ import annotations

import re
from typing import TYPE_CHECKING

import structlog

if TYPE_CHECKING:
    from shared.models import KeywordConfig

logger = structlog.get_logger(__name__)


class KeywordEngine:
    def match_keywords(self, text: str, config: KeywordConfig) -> list[str]:
        matched: set[str] = set()

        if config.boolean_query:
            boolean_matches = self._match_boolean_query(text, config.boolean_query)
            matched.update(boolean_matches)

        if config.match_type == "exact" or config.exact_match:
            exact_matches = self._match_exact(text, config.keywords)
            matched.update(exact_matches)

        if config.match_type == "partial" or config.partial_match:
            partial_matches = self._match_partial(text, config.keywords)
            matched.update(partial_matches)

        if config.match_type == "regex" or config.regex_pattern:
            if config.regex_pattern:
                regex_matches = self._match_regex(text, config.regex_pattern)
                matched.update(regex_matches)
            else:
                regex_matches = self._match_regex_keywords(text, config.keywords)
                matched.update(regex_matches)

        if not config.boolean_query and not config.exact_match and not config.partial_match and not config.regex_pattern:
            if config.match_type == "exact":
                matched.update(self._match_exact(text, config.keywords))
            elif config.match_type == "partial":
                matched.update(self._match_partial(text, config.keywords))
            elif config.match_type == "regex":
                matched.update(self._match_regex_keywords(text, config.keywords))

        return sorted(matched)

    def _match_exact(self, text: str, keywords: list[str]) -> list[str]:
        text_lower = text.lower()
        matched: list[str] = []
        for kw in keywords:
            if kw.lower() in text_lower:
                matched.append(kw)
        return matched

    def _match_partial(self, text: str, keywords: list[str]) -> list[str]:
        text_lower = text.lower()
        matched: list[str] = []
        for kw in keywords:
            parts = kw.lower().split()
            if any(part in text_lower for part in parts):
                matched.append(kw)
        return matched

    def _match_regex_keywords(self, text: str, keywords: list[str]) -> list[str]:
        matched: list[str] = []
        for kw in keywords:
            try:
                if re.search(kw, text, re.IGNORECASE):
                    matched.append(kw)
            except re.error:
                logger.warning("invalid_regex_keyword", keyword=kw)
                continue
        return matched

    def _match_regex(self, text: str, pattern: str) -> list[str]:
        try:
            if re.search(pattern, text, re.IGNORECASE):
                return [pattern]
        except re.error:
            logger.warning("invalid_regex_pattern", pattern=pattern)
        return []

    def _match_boolean_query(self, text: str, query: str) -> list[str]:
        try:
            tokens = self._tokenize_boolean_query(query)
            if self._evaluate_boolean(tokens, text):
                return [query.strip()]
        except Exception:
            logger.warning("boolean_query_evaluation_failed", query=query)
        return []

    def _tokenize_boolean_query(self, query: str) -> list:
        tokens: list = []
        i = 0
        while i < len(query):
            c = query[i]
            if c in "()":
                tokens.append(c)
                i += 1
            elif c.isspace():
                i += 1
            elif c == '"':
                end = query.find('"', i + 1)
                if end == -1:
                    raise ValueError("unclosed quote in boolean query")
                tokens.append(query[i + 1 : end])
                i = end + 1
            else:
                end = i
                while end < len(query) and not query[end].isspace() and query[end] not in "()":
                    end += 1
                token = query[i:end]
                if token.upper() in ("AND", "OR", "NOT"):
                    tokens.append(token.upper())
                else:
                    tokens.append(token)
                i = end
        return tokens

    def _evaluate_boolean(self, tokens: list, text: str) -> bool:
        def _eval_expr(idx: int) -> tuple[bool, int]:
            values: list[bool] = []
            ops: list[str] = []
            expect_operand = True
            negate = False
            i = idx

            while i < len(tokens):
                token = tokens[i]
                if token == "(":
                    result, i = _eval_expr(i + 1)
                    if negate:
                        result = not result
                        negate = False
                    values.append(result)
                    expect_operand = False
                elif token == ")":
                    break
                elif token == "NOT":
                    negate = True
                    i += 1
                    continue
                elif token in ("AND", "OR"):
                    ops.append(token)
                    expect_operand = True
                    i += 1
                else:
                    result = token.lower() in text.lower()
                    if negate:
                        result = not result
                        negate = False
                    values.append(result)
                    expect_operand = False
                    i += 1

            if not values:
                end = i + 1 if i < len(tokens) and tokens[i] == ")" else i
                return False, end

            while ops:
                and_indices = [j for j, op in enumerate(ops) if op == "AND"]
                if and_indices:
                    j = and_indices[0]
                    values[j] = values[j] and values.pop(j + 1)
                    ops.pop(j)
                else:
                    values[0] = values[0] or values.pop(1)
                    ops.pop(0)

            end = i + 1 if i < len(tokens) and tokens[i] == ")" else i
            return values[0], end

        result, _ = _eval_expr(0)
        return result
