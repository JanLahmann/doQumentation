"""sync-content.py drops upstream's authoring metadata and nothing else."""

from pathlib import Path

import pytest

PAGE = """---
# Core Metadata (REQUIRED)
title: Samplomatic
description: Docs
keywords: ["noise", "qiskit"]
category: ["Guides"]
creation_date: "2026-10-02"

# Content Features
content_features:
  interactive: false
  requires_qpu: false

# Reading Time
reading_time: "1 min"

in_page_toc_max_heading_level: 1
---

# Samplomatic

category: this line is prose.

```yaml
keywords: ["kept"]
```

{/* cspell:ignore mapsto */}

{/*
related_docs:
  - "/docs/guides/a"
prerequisites:
  - "Read b"
*/}
"""


def test_drops_metadata_and_keeps_the_rest(sync_content):
    assert sync_content.drop_authoring_metadata(PAGE) == """---
title: Samplomatic
description: Docs
in_page_toc_max_heading_level: 1
---

# Samplomatic

category: this line is prose.

```yaml
keywords: ["kept"]
```

{/* cspell:ignore mapsto */}
"""


@pytest.mark.parametrize("value", [
    "keywords:\n  - a\n  - b",
    "keywords:\n- a\n- b",
    'keywords: [\n  "a",\n  "b"\n]',
    "content_features:\n  a: 1\n\n  b: 2",
])
def test_drops_every_line_of_a_value(sync_content, value):
    src = f"---\ntitle: T\n{value}\nslug: ./t\n---\nBody\n"
    assert sync_content.drop_authoring_metadata(src) == "---\ntitle: T\nslug: ./t\n---\nBody\n"


def test_transform_mdx_drops_the_comment(sync_content):
    src = "Body\n\n{/*\nrelated_docs:\n  - \"/docs/guides/a\"\n*/}\n"
    assert sync_content.transform_mdx(src, Path("a.ipynb")) == "Body\n"


def test_page_without_metadata_is_untouched(sync_content):
    for src in ("---\ntitle: T\n\n# note\nslug: ./t\n---\n\nBody\n",
                "keywords: x\n\n---\n\nBody\n\n---\n",
                "{/*\n  DO NOT EDIT\n*/}\n\nBody\n",
                "A\n\n```mdx\n{/*\nrelated_docs:\n*/}\n```\n\nB\n"):
        assert sync_content.drop_authoring_metadata(src) == src
