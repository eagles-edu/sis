<?php

define('NO_OUTPUT_BUFFERING', true);
require_once(__DIR__ . '/../../config.php');
require_once($CFG->libdir . '/adminlib.php');

admin_externalpage_setup('enrol_sis_import_users');
$context = context_system::instance();
require_capability('moodle/site:uploadusers', $context);

$url = new moodle_url('/enrol/sis/import.php');
$title = get_string('rosterimporttitle', 'enrol_sis');
$PAGE->set_context($context);
$PAGE->set_url($url);
$PAGE->set_title($title);
$PAGE->set_heading($title);
$importer = new \enrol_sis\local\roster_importer();
$storage = get_file_storage();
$expiredfiles = $storage->get_area_files($context->id, 'enrol_sis', 'roster_draft', false, '', false);
foreach ($expiredfiles as $expiredfile) {
    if ($expiredfile->get_timecreated() < time() - 1800) {
        $expiredfile->delete();
    }
}
$draft = $SESSION->sisrosterimportdraft ?? null;
$draftvalid = is_array($draft) &&
    (int)($draft['userid'] ?? 0) === (int)$USER->id &&
    (int)($draft['expires'] ?? 0) >= time() &&
    preg_match('/^[a-f0-9]{48}$/', (string)($draft['token'] ?? ''));
$submittedtoken = optional_param('applytoken', '', PARAM_ALPHANUMEXT);
$confirmmode = $submittedtoken !== '' || ($draftvalid && ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET');

$deleteDraft = static function (?array $filedraft) use ($storage, $context): void {
    if (!$filedraft || empty($filedraft['filename'])) {
        return;
    }
    $file = $storage->get_file(
        $context->id,
        'enrol_sis',
        'roster_draft',
        (int)($filedraft['userid'] ?? 0),
        '/',
        clean_param((string)$filedraft['filename'], PARAM_FILE)
    );
    if ($file) {
        $file->delete();
    }
};

if (!$draftvalid && is_array($draft)) {
    $deleteDraft($draft);
    unset($SESSION->sisrosterimportdraft);
    $draft = null;
}

$form = new \enrol_sis\form\import($url, ['confirm' => $confirmmode]);
if ($confirmmode && $draftvalid) {
    $form->set_data((object)['applytoken' => $draft['token']]);
}

echo $OUTPUT->header();
echo $OUTPUT->heading($title);

if ($form->is_cancelled()) {
    $deleteDraft($draftvalid ? $draft : null);
    unset($SESSION->sisrosterimportdraft);
    redirect($url);
}

$data = $form->get_data();
if ($data && $confirmmode) {
    try {
        if (!$draftvalid || !hash_equals((string)$draft['token'], (string)($data->applytoken ?? ''))) {
            throw new \moodle_exception('rosterimportexpired', 'enrol_sis');
        }
        $file = $storage->get_file(
            $context->id,
            'enrol_sis',
            'roster_draft',
            (int)$USER->id,
            '/',
            clean_param((string)$draft['filename'], PARAM_FILE)
        );
        if (!$file) {
            throw new \moodle_exception('rosterimportexpired', 'enrol_sis');
        }
        $content = $file->get_content();
        if (!hash_equals((string)$draft['sha256'], hash('sha256', $content))) {
            throw new \moodle_exception('rosterimportexpired', 'enrol_sis');
        }
        $rows = $importer->parse_csv($content);
        $importer->preflight($rows);

        // Consume the session-bound token and retained file before processing so apply cannot be replayed.
        unset($SESSION->sisrosterimportdraft);
        $file->delete();
        $result = $importer->import_csv($rows);
        echo $OUTPUT->notification(get_string('rosterimportresult', 'enrol_sis') . ': ' . $result['count'], 'notifysuccess');
        if (!empty($result['stats'])) {
            $summaries = [];
            foreach ($result['stats'] as $label => $count) {
                $summaries[] = $label . ': ' . (int)$count;
            }
            echo html_writer::tag('p', s(implode(' | ', $summaries)));
        }
        if (!empty($result['pending'])) {
            echo $OUTPUT->notification(get_string('sislinkfailed', 'enrol_sis'), 'notifyproblem');
        }
        echo html_writer::tag('p', get_string('continue'), ['class' => 'mt-3']);
    } catch (\Throwable $error) {
        debugging('SIS roster CSV import failed: ' . get_class($error), DEBUG_DEVELOPER);
        $message = get_string('rosterimportinvalid', 'enrol_sis');
        if ($error instanceof \moodle_exception && $error->module === 'enrol_sis') {
            if ($error->errorcode === 'rostermissingcourses') {
                $message = get_string('rostermissingcourses', 'enrol_sis', $error->a);
            } else if ($error->errorcode === 'rostermissingcohort') {
                $message = get_string('rostermissingcohort', 'enrol_sis', $error->a);
            } else if ($error->errorcode === 'rosterimportnotconfigured') {
                $message = get_string('rosterimportnotconfigured', 'enrol_sis');
            } else if ($error->errorcode === 'sisdisabled') {
                $message = get_string('sisdisabled', 'enrol_sis');
            } else if ($error->errorcode === 'rosterimportexpired') {
                $message = get_string('rosterimportexpired', 'enrol_sis');
            }
        }
        echo $OUTPUT->notification(s($message), 'notifyproblem');
    }
} else if ($data) {
    try {
        $content = $form->get_file_content('rosterfile');
        $rows = $importer->parse_csv($content);
        $importer->preflight($rows);

        $deleteDraft($draftvalid ? $draft : null);
        $token = bin2hex(random_bytes(24));
        $filename = $token . '.csv';
        $storage->create_file_from_string([
            'contextid' => $context->id,
            'component' => 'enrol_sis',
            'filearea' => 'roster_draft',
            'itemid' => (int)$USER->id,
            'filepath' => '/',
            'filename' => $filename,
            'userid' => (int)$USER->id,
        ], $content);
        $draft = [
            'token' => $token,
            'filename' => $filename,
            'sha256' => hash('sha256', $content),
            'userid' => (int)$USER->id,
            'expires' => time() + 900,
        ];
        $SESSION->sisrosterimportdraft = $draft;

        $preview = [];
        foreach (array_slice($rows, 0, 10) as $row) {
            $preview[] = [$row['eaglesId'], $row['studentNumber'], $row['fullName'], $row['level']];
        }
        echo $OUTPUT->notification(get_string('rosterimportpreview', 'enrol_sis') . ' Rows: ' . count($rows), 'notifymessage');
        $table = new html_table();
        $table->head = ['Eagles ID', 'Student number', 'Student', 'SIS level'];
        $table->data = $preview;
        echo html_writer::table($table);

        $form = new \enrol_sis\form\import($url, ['confirm' => true]);
        $form->set_data((object)['applytoken' => $token]);
    } catch (\Throwable $error) {
        debugging('SIS roster CSV preview failed: ' . get_class($error), DEBUG_DEVELOPER);
        $message = get_string('rosterimportinvalid', 'enrol_sis');
        if ($error instanceof \moodle_exception && $error->module === 'enrol_sis') {
            if ($error->errorcode === 'rostermissingcourses') {
                $message = get_string('rostermissingcourses', 'enrol_sis', $error->a);
            } else if ($error->errorcode === 'rostermissingcohort') {
                $message = get_string('rostermissingcohort', 'enrol_sis', $error->a);
            }
        }
        echo $OUTPUT->notification(s($message), 'notifyproblem');
    }
} else if ($confirmmode && $draftvalid) {
    try {
        $file = $storage->get_file($context->id, 'enrol_sis', 'roster_draft', (int)$USER->id, '/', $draft['filename']);
        if (!$file || !hash_equals((string)$draft['sha256'], hash('sha256', $file->get_content()))) {
            throw new \moodle_exception('rosterimportexpired', 'enrol_sis');
        }
        $rows = $importer->parse_csv($file->get_content());
        $importer->preflight($rows);
        echo $OUTPUT->notification(get_string('rosterimportpreview', 'enrol_sis') . ' Rows: ' . count($rows), 'notifymessage');
        $preview = [];
        foreach (array_slice($rows, 0, 10) as $row) {
            $preview[] = [$row['eaglesId'], $row['studentNumber'], $row['fullName'], $row['level']];
        }
        $table = new html_table();
        $table->head = ['Eagles ID', 'Student number', 'Student', 'SIS level'];
        $table->data = $preview;
        echo html_writer::table($table);
    } catch (\Throwable $error) {
        $deleteDraft($draft);
        unset($SESSION->sisrosterimportdraft);
        echo $OUTPUT->notification(s(get_string('rosterimportexpired', 'enrol_sis')), 'notifyproblem');
        $form = new \enrol_sis\form\import($url);
    }
}

$form->display();
echo $OUTPUT->footer();
