<?php

namespace enrol_sis\local;

defined('MOODLE_INTERNAL') || die();

/** Validates SIS Moodle CSV exports and applies them through Moodle's user-upload processor. */
class roster_importer {
    private const MAX_FILE_BYTES = 10485760;
    private const MAX_ROWS = 5000;
    private const HEADERS = [
        'username', 'firstname', 'lastname', 'email', 'password', 'auth', 'idnumber', 'institution', 'department',
        'city', 'country', 'timezone', 'lang', 'mailformat', 'maildisplay', 'maildigest', 'htmleditor', 'autosubscribe',
        'emailstop', 'interests', 'theme', 'icq', 'msn', 'aim', 'yahoo', 'phone1', 'phone2', 'address', 'url',
        'description', 'descriptionformat', 'oldusername', 'deleted', 'suspended', 'alternatename', 'lastnamephonetic',
        'firstnamephonetic', 'middlename', 'cohort1', 'cohort2', 'cohort3', 'course1', 'type1', 'role1', 'group1',
        'enroltimestart1', 'enrolperiod1', 'enrolstatus1', 'course2', 'type2', 'role2', 'group2', 'enroltimestart2',
        'enrolperiod2', 'enrolstatus2', 'sysrole1', 'sysrole2', 'sysrole3', 'categoryrole1', 'category1', 'category2',
        'mnethostid',
    ];
    private const NATIVE_HEADERS = [
        'username', 'firstname', 'lastname', 'email', 'password', 'auth', 'idnumber', 'institution', 'department',
        'city', 'country', 'timezone', 'lang', 'mailformat', 'maildisplay', 'maildigest', 'htmleditor', 'autosubscribe',
        'emailstop', 'interests', 'theme', 'phone1', 'phone2', 'address',
        'description', 'descriptionformat', 'oldusername', 'deleted', 'suspended', 'alternatename', 'lastnamephonetic',
        'firstnamephonetic', 'middlename',
    ];
    private array $parseissues = [];

    public function parse_issues(): array {
        return $this->parseissues;
    }

    public function parse_csv(string $content): array {
        global $CFG;
        $this->parseissues = [];
        if ($content === '' || strlen($content) > self::MAX_FILE_BYTES) {
            throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
        }
        $stream = fopen('php://temp', 'w+b');
        if ($stream === false || fwrite($stream, $content) !== strlen($content)) {
            if (is_resource($stream)) {
                fclose($stream);
            }
            throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
        }
        try {
            rewind($stream);
            $header = fgetcsv($stream, 0, ',', '"', '');
            if (!is_array($header)) {
                throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
            }
            $header[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string)$header[0]);
            $headers = array_map(static fn($value): string => strtolower(trim((string)$value)), $header);
            if ($headers !== self::HEADERS) {
                throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
            }
            $rows = [];
            $candidates = [];
            $csvrownumber = 1;
            while (($values = fgetcsv($stream, 0, ',', '"', '')) !== false) {
                $csvrownumber++;
                if (count(array_filter($values, static fn($value): bool => trim((string)$value) !== '')) === 0) {
                    continue;
                }
                if (count($candidates) + count($this->parseissues) >= self::MAX_ROWS) {
                    throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
                }
                if (count($values) !== count(self::HEADERS)) {
                    $this->parseissues[] = ['rowNumber' => $csvrownumber, 'eaglesId' => '', 'code' => 'row_column_count'];
                    continue;
                }
                $record = array_combine(self::HEADERS, array_map(static fn($value): string => trim((string)$value), $values));
                if (!is_array($record)) {
                    throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
                }
                try {
                    $level = cohort_mapping::level_for_idnumber($record['cohort1']);
                } catch (\Throwable $error) {
                    $this->parseissues[] = ['rowNumber' => $csvrownumber, 'eaglesId' => $record['username'], 'code' => 'level_mapping_invalid'];
                    continue;
                }
                $row = [
                    'rowNumber' => $csvrownumber,
                    'eaglesId' => $record['username'],
                    'studentNumber' => $record['idnumber'],
                    'englishName' => $record['firstname'],
                    'fullName' => $record['lastname'],
                    'email' => strtolower($record['email']),
                    'password' => $record['password'],
                    'level' => $level,
                    'cohort1' => $record['cohort1'],
                    'cohort2' => $record['cohort2'],
                    'cohort3' => $record['cohort3'],
                    'native' => array_intersect_key($record, array_flip(self::NATIVE_HEADERS)),
                ];
                if ($row['eaglesId'] === '' || !preg_match('/^[a-z0-9._@-]{1,100}$/', $row['eaglesId']) ||
                        !ctype_digit($row['studentNumber']) || (int)$row['studentNumber'] < 1 ||
                        $row['englishName'] === '' || $row['fullName'] === '' || $row['password'] === '' ||
                        !validate_email($row['email'])) {
                    $this->parseissues[] = ['rowNumber' => $csvrownumber, 'eaglesId' => $row['eaglesId'], 'code' => 'required_field_invalid'];
                    continue;
                }
                $expectedcohort3 = in_array($level, ['A2 Flyers', 'A2 KET', 'B1 PET'], true) ? 'ielts' : '';
                if ($row['cohort2'] !== 'eaglesclub' || $row['cohort3'] !== $expectedcohort3 ||
                        $record['institution'] !== 'The Eagles Club' || $record['city'] !== 'TP Ho Chi Minh' ||
                        $record['country'] !== 'VN' || $record['timezone'] !== 'Asia/Ho_Chi_Minh' ||
                        $record['lang'] !== 'vi' || $record['mailformat'] !== '1' || $record['maildisplay'] !== '2' ||
                        $record['maildigest'] !== '1' || $record['htmleditor'] !== '0' ||
                        $record['autosubscribe'] !== '1' || $record['emailstop'] !== '0' ||
                        $record['deleted'] !== '' || $record['suspended'] !== '' ||
                        $record['course1'] !== '' || $record['course2'] !== '') {
                    $this->parseissues[] = ['rowNumber' => $csvrownumber, 'eaglesId' => $row['eaglesId'], 'code' => 'default_fields_invalid'];
                    continue;
                }
                $candidates[] = $row;
            }
            $keycounts = ['eaglesId' => [], 'studentNumber' => [], 'email' => []];
            foreach ($candidates as $row) {
                foreach (array_keys($keycounts) as $key) {
                    if ($key === 'email' && !empty($CFG->allowaccountssameemail)) {
                        continue;
                    }
                    $value = $key === 'email' ? strtolower($row[$key]) : $row[$key];
                    $keycounts[$key][$value] = ($keycounts[$key][$value] ?? 0) + 1;
                }
            }
            foreach ($candidates as $row) {
                $duplicate = false;
                foreach (array_keys($keycounts) as $key) {
                    if ($key === 'email' && !empty($CFG->allowaccountssameemail)) {
                        continue;
                    }
                    $value = $key === 'email' ? strtolower($row[$key]) : $row[$key];
                    if (($keycounts[$key][$value] ?? 0) > 1) {
                        $this->parseissues[] = [
                            'rowNumber' => (int)$row['rowNumber'],
                            'eaglesId' => (string)$row['eaglesId'],
                            'code' => 'duplicate_' . $key,
                        ];
                        $duplicate = true;
                    }
                }
                if (!$duplicate) {
                    $rows[] = $row;
                }
            }
            if (!$rows) {
                if ($this->parseissues) {
                    return [];
                }
                throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
            }
            return $rows;
        } catch (\moodle_exception $error) {
            throw $error;
        } catch (\Throwable $error) {
            throw new \moodle_exception('rosterimportinvalid', 'enrol_sis', '', null, get_class($error));
        } finally {
            fclose($stream);
        }
    }

    /** Validate rows independently so one target-side conflict cannot block unrelated students. */
    public function preflight(array $rows): array {
        global $CFG, $DB;
        $contextid = \context_system::instance()->id;
        $validrows = [];
        $issues = $this->parseissues;
        $addissue = static function (array $row, string $code) use (&$issues): void {
            $issues[] = [
                'rowNumber' => (int)($row['rowNumber'] ?? 0),
                'eaglesId' => (string)($row['eaglesId'] ?? ''),
                'code' => $code,
            ];
        };
        foreach ($rows as $row) {
            $rowissues = [];
            $courseidnumber = cohort_mapping::course_idnumber($row['level']);
            $courses = $DB->get_records('course', ['idnumber' => $courseidnumber], '', 'id,idnumber');
            if (count($courses) !== 1 || (int)reset($courses)->id === SITEID) {
                $rowissues[] = 'course_missing';
            }
            $passworderror = null;
            if (!check_password_policy($row['password'], $passworderror)) {
                $rowissues[] = 'password_policy';
            }
            $user = $DB->get_record('user', ['username' => $row['eaglesId'], 'deleted' => 0]);
            if ($user && (string)$user->idnumber !== $row['studentNumber']) {
                $rowissues[] = 'username_student_number_conflict';
            }
            $numbermatches = $DB->get_records('user', ['idnumber' => $row['studentNumber'], 'deleted' => 0], '', 'id,username');
            foreach ($numbermatches as $match) {
                if (!$user || (int)$match->id !== (int)$user->id) {
                    $rowissues[] = 'student_number_in_use';
                    break;
                }
            }
            if (empty($CFG->allowaccountssameemail) && $DB->record_exists_select(
                    'user', 'LOWER(email) = LOWER(?) AND username <> ? AND deleted = 0', [$row['email'], $row['eaglesId']])) {
                $rowissues[] = 'email_in_use';
            }
            try {
                $identity = cohort_mapping::for_level($row['level']);
                $this->validate_cohort($contextid, $identity['idnumber'], $identity['name']);
                $this->validate_cohort($contextid, 'eaglesclub', 'Eagles Club');
                if ($row['cohort3'] === 'ielts') {
                    $this->validate_cohort($contextid, 'ielts', 'B2+ IELTS');
                }
            } catch (\Throwable $error) {
                $rowissues[] = $error instanceof \moodle_exception && $error->errorcode === 'rostermissingcohort'
                    ? 'cohort_missing'
                    : 'cohort_conflict';
            }
            $link = $DB->get_record('enrol_sis_link', ['eaglesid' => $row['eaglesId']]);
            if ($link && $user && (int)$link->userid !== (int)$user->id) {
                $rowissues[] = 'sis_link_conflict';
            }
            foreach (array_unique($rowissues) as $code) {
                $addissue($row, $code);
            }
            if (!$rowissues) {
                $validrows[] = $row;
            }
        }
        return ['rows' => $validrows, 'issues' => $issues];
    }

    private function validate_cohort(int $contextid, string $idnumber, string $name): void {
        global $DB;
        $cohorts = $DB->get_records('cohort', ['contextid' => $contextid, 'idnumber' => $idnumber], '', 'id,name');
        if (count($cohorts) > 1 || ($cohorts && (string)reset($cohorts)->name !== $name)) {
            throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
        }
        if (!$cohorts && $DB->record_exists('cohort', ['contextid' => $contextid, 'name' => $name])) {
            throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
        }
        if (!$cohorts) {
            throw new \moodle_exception('rostermissingcohort', 'enrol_sis', '', $idnumber);
        }
    }

    private function build_native_csv(array $rows): string {
        $stream = fopen('php://temp', 'w+b');
        if ($stream === false) {
            throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
        }
        fputcsv($stream, self::NATIVE_HEADERS, ',', '"', '');
        foreach ($rows as $row) {
            fputcsv($stream, array_values(array_intersect_key($row['native'], array_flip(self::NATIVE_HEADERS))), ',', '"', '');
        }
        rewind($stream);
        $csv = stream_get_contents($stream);
        fclose($stream);
        if (!is_string($csv)) {
            throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
        }
        return $csv;
    }

    private function import_native_users(array $rows): array {
        global $CFG;
        require_once($CFG->libdir . '/csvlib.class.php');
        require_once($CFG->dirroot . '/' . $CFG->admin . '/tool/uploaduser/locallib.php');
        $instanceid = \csv_import_reader::get_new_iid('enrol_sis_roster');
        $reader = new \csv_import_reader($instanceid, 'enrol_sis_roster');
        $readcount = $reader->load_csv_content($this->build_native_csv($rows), 'UTF-8', 'comma');
        if ($readcount !== count($rows) + 1 || $reader->get_error() !== null) {
            $reader->cleanup(true);
            throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
        }
        $processor = new upload_processor($reader);
        $processor->get_file_columns();
        $processor->set_form_data((object)[
            'uutype' => UU_USER_ADD_UPDATE,
            'uupasswordnew' => 1,
            'uuupdatetype' => UU_UPDATE_FILEOVERRIDE,
            'uupasswordold' => 1,
            'uuforcepasswordchange' => UU_PWRESET_NONE,
            'uuallowrenames' => 0,
            'uuallowdeletes' => 0,
            'uuallowsuspends' => 0,
            'uunoemailduplicates' => empty($CFG->allowaccountssameemail) ? 1 : 0,
            'uustandardusernames' => 1,
            'uubulk' => UU_BULK_NONE,
        ]);
        ob_start();
        try {
            $processor->process();
        } finally {
            ob_end_clean();
            $reader->cleanup(true);
        }
        $counts = $processor->get_completion_counts();
        $processed = $counts['created'] + $counts['updated'] + $counts['unchanged'];
        if ($counts['errors'] > 0 || $counts['skipped'] > 0 || $processed !== count($rows)) {
            throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
        }
        return [
            'stats' => [
                'created' => $counts['created'],
                'updated' => $counts['updated'],
                'unchanged' => $counts['unchanged'],
            ],
        ];
    }

    private function apply_sis_memberships(array $rows, string $secret, string $importid): array {
        global $DB;
        $processor = new command_processor();
        $links = [];
        $now = time();
        foreach ($rows as $row) {
            $user = $DB->get_record('user', ['username' => $row['eaglesId'], 'deleted' => 0]);
            if (!$user || (string)$user->idnumber !== $row['studentNumber']) {
                throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
            }
            $base = ['eaglesId' => $row['eaglesId'], 'studentNumber' => $row['studentNumber']];
            $commands = [
                ['action' => 'upsert_user', 'payload' => $base + [
                    'englishName' => $row['englishName'], 'fullName' => $row['fullName'], 'email' => $row['email'],
                    'level' => $row['level'], 'moodleProfile' => [
                        'institution' => 'The Eagles Club',
                        'city' => 'TP Ho Chi Minh',
                        'country' => 'VN',
                        'timezone' => 'Asia/Ho_Chi_Minh',
                        'lang' => 'vi',
                        'mailformat' => 1,
                        'maildisplay' => 2,
                        'maildigest' => 1,
                        'htmleditor' => 0,
                        'autosubscribe' => 1,
                        'emailstop' => 0,
                    ],
                ]],
                ['action' => 'promote_student', 'payload' => $base + ['fromLevel' => '', 'toLevel' => $row['level']]],
                ['action' => 'add_cohort', 'payload' => $base + ['cohortIdnumber' => 'eaglesclub', 'cohortName' => 'Eagles Club']],
            ];
            if ($row['cohort3'] === 'ielts') {
                $commands[] = ['action' => 'add_cohort', 'payload' => $base + [
                    'cohortIdnumber' => 'ielts', 'cohortName' => 'B2+ IELTS',
                ]];
            }
            foreach ($commands as $commandindex => $command) {
                $id = 'roster' . $importid . substr(hash('sha256', $row['eaglesId']), 0, 16) .
                    $command['action'] . $commandindex;
                $receipt = $processor->apply(['id' => $id, 'action' => $command['action'], 'payload' => $command['payload']], false, $secret);
                if (($receipt['outcome'] ?? '') !== 'applied') {
                    throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
                }
            }
            $link = $DB->get_record('enrol_sis_link', ['eaglesid' => $row['eaglesId']]);
            if ($link) {
                $link->userid = (int)$user->id;
                $link->studentnumber = $row['studentNumber'];
                $link->status = 'pending';
                $link->lasterrorcode = null;
                $link->timemodified = $now;
                $DB->update_record('enrol_sis_link', $link);
            } else {
                $DB->insert_record('enrol_sis_link', (object)[
                    'userid' => (int)$user->id,
                    'eaglesid' => $row['eaglesId'],
                    'studentnumber' => $row['studentNumber'],
                    'status' => 'pending',
                    'lasterrorcode' => null,
                    'timecreated' => $now,
                    'timemodified' => $now,
                ]);
            }
            $links[] = ['eaglesId' => $row['eaglesId'], 'studentNumber' => (int)$row['studentNumber'], 'moodleUserId' => (int)$user->id];
        }
        return $links;
    }

    /** Record bounded exception metadata without logging roster values or exception messages. */
    private function record_apply_failure(array &$diagnostics, string $phase, \Throwable $error): string {
        $chain = [];
        $current = $error;
        for ($depth = 0; $current !== null && $depth < 5; $depth++, $current = $current->getPrevious()) {
            $entry = [
                'class' => get_class($current),
                'file' => basename($current->getFile()),
                'line' => (int)$current->getLine(),
            ];
            if ($current instanceof \moodle_exception) {
                $entry['errorcode'] = substr(clean_param($current->errorcode, PARAM_ALPHANUMEXT), 0, 80);
            }
            $chain[] = $entry;
        }
        $signaturedata = ['phase' => $phase, 'chain' => $chain];
        $signature = hash('sha256', json_encode($signaturedata, JSON_UNESCAPED_SLASHES));
        if (!isset($diagnostics[$signature])) {
            $diagnostics[$signature] = $signaturedata + ['count' => 0];
        }
        $diagnostics[$signature]['count']++;
        if ($error instanceof \moodle_exception) {
            $code = substr(clean_param($error->errorcode, PARAM_ALPHANUMEXT), 0, 80);
            return $code !== '' ? $code : 'apply_failed';
        }
        return 'apply_failed';
    }

    /** Emit aggregate technical metadata only; never include student identifiers or exception messages. */
    private function log_apply_diagnostics(string $importid, array $diagnostics): void {
        foreach ($diagnostics as $diagnostic) {
            error_log('[enrol_sis roster import] ' . json_encode([
                'import' => $importid,
                'failed_rows' => (int)$diagnostic['count'],
                'phase' => $diagnostic['phase'],
                'exceptions' => $diagnostic['chain'],
            ], JSON_UNESCAPED_SLASHES));
        }
    }

    public function import_csv(array $rows): array {
        global $DB;
        $baseurl = rtrim((string)get_config('enrol_sis', 'sisbaseurl'), '/');
        $secret = (string)get_config('enrol_sis', 'provisioningsecret');
        if ($baseurl === '' || strpos($baseurl, 'https://') !== 0 || $secret === '' || (bool)get_config('enrol_sis', 'dryrun')) {
            throw new \moodle_exception('rosterimportnotconfigured', 'enrol_sis');
        }
        if (!enrol_is_enabled('sis')) {
            throw new \moodle_exception('sisdisabled', 'enrol_sis');
        }
        $preflight = $this->preflight($rows);
        $validrows = $preflight['rows'];
        $issues = $preflight['issues'];
        if (!$validrows) {
            return [
                'count' => 0,
                'skipped' => count(array_unique(array_map(static fn(array $issue): string => (string)$issue['rowNumber'], $issues))),
                'linked' => 0,
                'pending' => 0,
                'stats' => ['created' => 0, 'updated' => 0, 'unchanged' => 0],
                'issues' => $issues,
                'diagnostics' => [],
            ];
        }
        $lockfactory = \core\lock\lock_config::get_lock_factory('enrol_sis');
        $lock = $lockfactory->get_lock('roster-import', 0);
        if (!$lock) {
            throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
        }
        try {
            $importid = bin2hex(random_bytes(6));
            $stats = ['created' => 0, 'updated' => 0, 'unchanged' => 0];
            $links = [];
            $diagnostics = [];
            foreach ($validrows as $row) {
                $transaction = $DB->start_delegated_transaction();
                $phase = 'native_user_import';
                try {
                    $native = $this->import_native_users([$row]);
                    $phase = 'sis_memberships';
                    $rowlinks = $this->apply_sis_memberships([$row], $secret, $importid);
                    $transaction->allow_commit();
                    foreach ($stats as $key => $count) {
                        $stats[$key] += (int)($native['stats'][$key] ?? 0);
                    }
                    foreach ($rowlinks as $link) {
                        $links[] = $link;
                    }
                } catch (\Throwable $error) {
                    $code = $this->record_apply_failure($diagnostics, $phase, $error);
                    try {
                        $transaction->rollback($error);
                    } catch (\Throwable $rolledback) {
                        $error = $rolledback;
                    }
                    $issues[] = [
                        'rowNumber' => (int)($row['rowNumber'] ?? 0),
                        'eaglesId' => (string)$row['eaglesId'],
                        'code' => $code ?: 'apply_failed',
                    ];
                }
            }

            $this->log_apply_diagnostics($importid, $diagnostics);

            $linked = 0;
            $pending = 0;
            $client = new sis_client();
            foreach ($links as $linkdata) {
                try {
                    $client->link_users($baseurl, $secret, [$linkdata]);
                    $DB->set_field('enrol_sis_link', 'status', 'active', ['eaglesid' => $linkdata['eaglesId']]);
                    $DB->set_field('enrol_sis_link', 'lasterrorcode', null, ['eaglesid' => $linkdata['eaglesId']]);
                    $DB->set_field('enrol_sis_link', 'timemodified', time(), ['eaglesid' => $linkdata['eaglesId']]);
                    $linked++;
                } catch (\Throwable $error) {
                    $pending++;
                    $issues[] = [
                        'rowNumber' => 0,
                        'eaglesId' => (string)$linkdata['eaglesId'],
                        'code' => 'sis_link_pending',
                    ];
                    mtrace('SIS roster link deferred for scheduled retry (' . get_class($error) . ').');
                }
            }

            $skippedrows = [];
            foreach ($issues as $issue) {
                if (($issue['code'] ?? '') !== 'sis_link_pending') {
                    $skippedrows[(string)($issue['rowNumber'] ?? $issue['eaglesId'] ?? '')] = true;
                }
            }
            return [
                'count' => array_sum($stats),
                'skipped' => count($skippedrows),
                'linked' => $linked,
                'pending' => $pending,
                'stats' => $stats,
                'issues' => $issues,
                'diagnostics' => array_values($diagnostics),
            ];
        } finally {
            $lock->release();
        }
    }
}

