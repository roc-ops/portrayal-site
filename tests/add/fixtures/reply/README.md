# A proposal with a vendor part, for the kit shell check

`reply.md` holds three files, each under a `### <box> box: <path>` heading in its own code block: a device, a
vendor PSU's contract and its skin. They are Portrayal's `spec/tests/fixtures/proposal-vendor-psu/` at
add-a-device 0bf5ad1a0, verbatim: the overlay switch with a vendor PSU, example/psu-650w@1.

`check-browser.py` reads it in `check_kit_shell_proposal_text`, which mounts the kit's shell over this proposal
with markup written into its text. The file's name is from the paste flow that once took such a reply; that
flow is gone (Portrayal #1998), and the fixture is kept for the files in it.
