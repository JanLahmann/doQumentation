"""lint-translation.py: the missing-import check sees MDX imports, not prose."""


def test_prose_starting_with_import_is_not_an_import(lint):
    en = [
        "import Foo from '@site/src/components/Foo';",
        "",
        "If you construct typed options objects,",
        "import them from `qiskit_ibm_runtime.options_models`, or pass a dict:",
        "",
        "```python",
        "import numpy as np",
        "```",
    ]
    tr = [
        "import Foo from '@site/src/components/Foo';",
        "",
        "Wenn du typisierte Optionsobjekte erstellst,",
        "importiere sie aus `qiskit_ibm_runtime.options_models` oder übergib ein Dict:",
        "",
        "```python",
        "import numpy as np",
        "```",
    ]
    assert lint.check_missing_imports(tr, en) == []


def test_dropped_mdx_import_is_reported(lint):
    en = ["import Foo from '@site/src/components/Foo';", "import {", "  A,", "} from 'x';"]
    tr = ["import {", "  A,", "} from 'x';"]
    found = lint.check_missing_imports(tr, en)
    assert [f[2] for f in found] == ["missing import: import Foo from '@site/src/components/Foo';"]


def test_import_shapes_are_seen(lint):
    en = [
        'import Tabs from "@theme/Tabs";',
        "import Foo, {Bar} from './x';",
        "import * as M from 'm'",
        "import './a.css';",
        "import Baz, {",
        "  Qux,",
        "} from 'y';",
        "```python",
        "import numpy as np",
        "```",
    ]
    found = sorted(f[2] for f in lint.check_missing_imports(["```python", "import numpy as np", "```"], en))
    assert found == sorted("missing import: " + l for l in en[:5])
