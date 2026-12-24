"""Steps every test takes on the shared setup screen."""


def everyone_plays(page, count):
    """Make the first `count` seats people instead of CPUs."""
    for seat in page.locator("#setup [data-kind=human]").all()[:count]:
        seat.click()


def open_options(page):
    options = page.locator("#setup #options:not([open]) summary")
    if options.count():
        options.click()
