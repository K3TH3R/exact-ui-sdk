"""One browser test per fixture app under test/, with only the Contract files that app reaches."""

load("@aspect_rules_js//js:defs.bzl", "js_test")
load(":web_test_inputs.bzl", "EXACT_COMMIT", "WEB_TEST_CONTRACTS")

def web_tests(name, shards = {}):
    """Declares a js_test for each fixture app in WEB_TEST_CONTRACTS and a test_suite holding them.

    Args:
      name: the test_suite's name.
      shards: shard counts by fixture app; an app it leaves out runs in one shard.
    """
    for app, contracts in WEB_TEST_CONTRACTS.items():
        js_test(
            name = app,
            size = "large",
            args = [
                "--fixture",
                "test/" + app,
                "--exact-commit",
                EXACT_COMMIT,
            ],
            data = native.glob(["test/%s/**" % app]) + contracts + [
                "package.json",
                "test-web.mjs",
            ],
            entry_point = "bazel-web.mjs",
            env_inherit = [
                "EXACT",
                "EXACT_TOOL_PATH",
                "EXACT_UI_SDK_WEBKIT_CLIENTS",
                "PLAYWRIGHT_BROWSERS_PATH",
            ],
            flaky = True,
            shard_count = shards.get(app),
            tags = ["manual"],
        )
    native.test_suite(
        name = name,
        tags = ["manual"],
        tests = [":" + app for app in WEB_TEST_CONTRACTS],
        visibility = ["//:__pkg__"],
    )
