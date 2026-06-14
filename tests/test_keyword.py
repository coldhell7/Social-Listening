from __future__ import annotations

import pytest

from backend.core.keyword.engine import KeywordEngine
from shared.models import KeywordConfig, MatchType


@pytest.fixture
def engine() -> KeywordEngine:
    return KeywordEngine()


class TestKeywordEngine:
    def test_exact_match(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(keywords=["cryptocurrency"], match_type="exact")
        result = engine.match_keywords("I love cryptocurrency and blockchain", config)
        assert "cryptocurrency" in result
        assert len(result) == 1

    def test_exact_match_no_result(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(keywords=["bitcoin"], match_type="exact")
        result = engine.match_keywords("I love crypto", config)
        assert len(result) == 0

    def test_partial_match(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(keywords=["crypto"], match_type="partial")
        result = engine.match_keywords("I love cryptocurrency", config)
        assert "crypto" in result

    def test_partial_match_multi_word(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(keywords=["machine learning"], match_type="partial")
        result = engine.match_keywords("I love machine intelligence", config)
        assert "machine learning" in result

    def test_regex_match(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(
            keywords=[],
            match_type="regex",
            regex_pattern=r"\b\d{4}\b",
        )
        result = engine.match_keywords("The year 2024 is here", config)
        assert len(result) == 1

    def test_regex_no_match(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(
            keywords=[],
            match_type="regex",
            regex_pattern=r"\b\d{5}\b",
        )
        result = engine.match_keywords("The year 2024 is here", config)
        assert len(result) == 0

    def test_boolean_query_and(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(
            keywords=[],
            match_type="exact",
            boolean_query="blockchain AND crypto",
        )
        result = engine.match_keywords("blockchain and crypto are great", config)
        assert len(result) == 1

    def test_boolean_query_and_no_match(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(
            keywords=[],
            match_type="exact",
            boolean_query="blockchain AND crypto",
        )
        result = engine.match_keywords("blockchain is great", config)
        assert len(result) == 0

    def test_boolean_query_or(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(
            keywords=[],
            match_type="exact",
            boolean_query="blockchain OR crypto",
        )
        result = engine.match_keywords("crypto is great", config)
        assert len(result) == 1

    def test_boolean_query_not(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(
            keywords=[],
            match_type="exact",
            boolean_query="blockchain AND NOT crypto",
        )
        result = engine.match_keywords("blockchain without crypto", config)
        assert len(result) == 0

        result = engine.match_keywords("blockchain only", config)
        assert len(result) == 1

    def test_multiple_keywords(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(
            keywords=["bitcoin", "ethereum", "solana"],
            match_type="exact",
        )
        result = engine.match_keywords("I love bitcoin and ethereum", config)
        assert "bitcoin" in result
        assert "ethereum" in result
        assert "solana" not in result

    def test_case_insensitive(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(keywords=["Bitcoin"], match_type="exact")
        result = engine.match_keywords("I love BITCOIN", config)
        assert "Bitcoin" in result

    def test_no_match(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(keywords=["nonexistent"], match_type="exact")
        result = engine.match_keywords("completely unrelated text", config)
        assert len(result) == 0

    def test_boolean_complex(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(
            keywords=[],
            match_type="exact",
            boolean_query="(AI OR artificial) AND intelligence",
        )
        result = engine.match_keywords("AI intelligence is the future", config)
        assert len(result) == 1

        result = engine.match_keywords("artificial intelligence is here", config)
        assert len(result) == 1

        result = engine.match_keywords("completely unrelated text", config)
        assert len(result) == 0

        result = engine.match_keywords("AI only", config)
        assert len(result) == 0

    def test_partial_match_on_empty_text(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(keywords=["test"], match_type="partial")
        result = engine.match_keywords("", config)
        assert len(result) == 0

    def test_exact_match_with_special_chars(self, engine: KeywordEngine) -> None:
        config = KeywordConfig(keywords=["C++"], match_type="exact")
        result = engine.match_keywords("I write C++ code", config)
        assert "C++" in result
