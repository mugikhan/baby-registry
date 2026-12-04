-- Move the event date out of the default heading subtitle into the new date field.
UPDATE settings
SET home_page = replace(
  home_page,
  '"subtitle":"Baby Khan’s baby shower · 30 Jan 2027"',
  '"subtitle":"Baby Khan’s baby shower","date":"2027-01-30"'
);
