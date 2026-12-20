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
        'emailstop', 'interests', 'theme', 'icq', 'msn', 'aim', 'yahoo', 'phone1', 'phone2', 'address', 'url',
        'description', 'descriptionformat', 'oldusername', 'deleted', 'suspended', 'alternatename', 'lastnamephonetic',
        'firstnamephonetic', 'middlename',
    ];

    public function parse_csv(string $content): array {
        global $CFG;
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
            $seenids = [];
            $seennumbers = [];
            $seenemails = [];
            while (($values = fgetcsv($stream, 0, ',', '"', '')) !== false) {
                if (count(array_filter($values, static fn($value): bool => trim((string)$value) !== '')) === 0) {
                    continue;
                }
                if (count($rows) >= self::MAX_ROWS || count($values) !== count(self::HEADERS)) {
                    throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
                }
                $record = array_combine(self::HEADERS, array_map(static fn($value): string => trim((string)$value), $values));
                if (!is_array($record)) {
                    throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
                }
                try {
                    $level = cohort_mapping::level_for_idnumber($record['cohort1']);
                } catch (\Throwable $error) {
                    throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
                }
                $row = [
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
                    throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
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
                    throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
                }
                if (isset($seenids[$row['eaglesId']]) || isset($seennumbers[$row['studentNumber']]) ||
                        (empty($CFG->allowaccountssameemail) && isset($seenemails[$row['email']]))) {
                    throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
                }
                $seenids[$row['eaglesId']] = true;
                $seennumbers[$row['studentNumber']] = true;
                $seenemails[$row['email']] = true;
                $rows[] = $row;
            }
            if (!$rows) {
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

    public function preflight(array $rows): void {
        global $CFG, $DB;
        $contextid = \context_system::instance()->id;
        $passwordservice = \core\di::get(\core\authentication\password::class);
        $levels = array_values(array_unique(array_map(static fn(array $row): string => $row['level'], $rows)));
        $missingcourses = [];
        foreach ($levels as $level) {
            $courseidnumber = cohort_mapping::course_idnumber($level);
            $courses = $DB->get_records('course', ['idnumber' => $courseidnumber], '', 'id,idnumber');
            if (count($courses) !== 1 || (int)reset($courses)->id === SITEID) {
                $missingcourses[] = $courseidnumber;
            }
        }
        if ($missingcourses) {
            throw new \moodle_exception('rostermissingcourses', 'enrol_sis', '', implode(', ', $missingcourses));
        }
        foreach ($rows as $row) {
            $passworderror = null;
            if (!$passwordservice->check_policy($row['password'], $passworderror)) {
                throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
            }
            $user = $DB->get_record('user', ['username' => $row['eaglesId'], 'deleted' => 0]);
            if ($user && (string)$user->idnumber !== $row['studentNumber']) {
                throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
            }
            $numbermatches = $DB->get_records('user', ['idnumber' => $row['studentNumber'], 'deleted' => 0], '', 'id,username');
            foreach ($numbermatches as $match) {
                if (!$user || (int)$match->id !== (int)$user->id) {
                    throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
                }
            }
            if (empty($CFG->allowaccountssameemail) && $DB->record_exists_select(
                    'user', 'LOWER(email) = LOWER(?) AND username <> ? AND deleted = 0', [$row['email'], $row['eaglesId']])) {
                throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
            }
            $identity = cohort_mapping::for_level($row['level']);
            $this->validate_cohort($contextid, $identity['idnumber'], $identity['name']);
            $this->validate_cohort($contextid, 'eaglesclub', 'Eagles Club');
            if ($row['cohort3'] === 'ielts') {
                $this->validate_cohort($contextid, 'ielts', 'B2+ IELTS');
            }
            $link = $DB->get_record('enrol_sis_link', ['eaglesid' => $row['eaglesId']]);
            if ($link && $user && (int)$link->userid !== (int)$user->id) {
                throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
            }
        }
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
        $this->preflight($rows);
        $lockfactory = \core\lock\lock_config::get_lock_factory('enrol_sis');
        $lock = $lockfactory->get_lock('roster-import', 0);
        if (!$lock) {
            throw new \moodle_exception('rosterimportinvalid', 'enrol_sis');
        }
        try {
            $native = $this->import_native_users($rows);
            $importid = bin2hex(random_bytes(6));
            $links = $this->apply_sis_memberships($rows, $secret, $importid);
            $pending = count($links);
            try {
                $client = new sis_client();
                foreach (array_chunk($links, 250) as $batch) {
                    $client->link_users($baseurl, $secret, $batch);
                    foreach ($batch as $linkdata) {
                        $DB->set_field('enrol_sis_link', 'status', 'active', ['eaglesid' => $linkdata['eaglesId']]);
                        $DB->set_field('enrol_sis_link', 'lasterrorcode', null, ['eaglesid' => $linkdata['eaglesId']]);
                        $DB->set_field('enrol_sis_link', 'timemodified', time(), ['eaglesid' => $linkdata['eaglesId']]);
                    }
                    $pending -= count($batch);
                }
            } catch (\Throwable $error) {
                mtrace('SIS roster link deferred for scheduled retry (' . get_class($error) . ').');
            }
            return [
                'count' => count($rows),
                'linked' => count($links) - $pending,
                'pending' => $pending,
                'stats' => $native['stats'],
            ];
        } finally {
            $lock->release();
        }
    }
}

