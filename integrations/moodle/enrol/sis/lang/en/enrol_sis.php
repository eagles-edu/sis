<?php

$string['pluginname'] = 'SIS enrolment';
$string['pluginname_desc'] = 'Student accounts, course enrolments, and cohorts controlled by SIS.';
$string['sisbaseurl'] = 'SIS base URL';
$string['sisbaseurl_desc'] = 'HTTPS origin for the SIS API, without a trailing slash.';
$string['provisioningsecret'] = 'Provisioning shared secret';
$string['provisioningsecret_desc'] = 'Dedicated secret shared only with the SIS provisioning middleware.';
$string['dryrun'] = 'Dry run';
$string['dryrun_desc'] = 'Poll and validate commands without changing users, enrolments, or cohorts.';
$string['pollbatchsize'] = 'Poll batch size';
$string['pollbatchsize_desc'] = 'Maximum ordered SIS commands to process per scheduled run.';
$string['rosterimport'] = 'Import SIS roster CSV';
$string['rosterimportlink'] = 'Open the SIS roster CSV importer';
$string['rosterimporttitle'] = 'Import current students from SIS';
$string['rosterimporthelp'] = 'Upload the SIS-generated CSV once. Preview reports row-level issues and shows the rows eligible for import. Apply uses the retained file and imports each eligible row independently, so an invalid row does not block valid students. The import creates or updates Moodle accounts from SIS profile fields, applies SIS course and cohort memberships, and creates the SIS link. SIS password changes are sent through the SIS Moodle password-change tool. Do not also upload this cutover roster through Moodle native Upload users.';
$string['applyroster'] = 'Apply roster';
$string['previewroster'] = 'Preview roster';
$string['rosterimportresult'] = 'Roster import result';
$string['rosterimportpreview'] = 'Review the eligible rows and any reported row issues, then select Apply roster. The retained CSV will be used without uploading it again.';
$string['rosterimportexpired'] = 'The roster preview expired or is no longer available. Upload the SIS CSV again to create a new preview.';
$string['rosterimportnotconfigured'] = 'Roster import is unavailable until the HTTPS SIS URL and provisioning secret are configured and dry run is disabled.';
$string['sisdisabled'] = 'Enable the SIS enrolment plugin before importing the roster.';
$string['rosterimportinvalid'] = 'The CSV is invalid or does not match the SIS Moodle export format.';
$string['rostermissingcourses'] = 'Create a Moodle course or set its course ID number to match each SIS level before importing: {$a}. No roster accounts were changed.';
$string['rostermissingcohort'] = 'The required existing Moodle cohort is missing or its ID number conflicts with SIS: {$a}. Repair the existing cohort mapping before importing. No roster accounts were changed.';
$string['sislinkfailed'] = 'Moodle users and SIS memberships were imported, but SIS linking is pending. The scheduled task will retry the signed link.';
$string['sislinkrejected'] = 'SIS rejected the Moodle roster link.';
