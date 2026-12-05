<?php

namespace enrol_sis\local;

defined('MOODLE_INTERNAL') || die();

/** Maps canonical SIS levels to the exact cohorts already established in Moodle. */
class cohort_mapping {
    private const LEVELS = [
        'Eggs & Chicks' => ['idnumber' => 'eggschicks', 'name' => 'Pre-A1 Eggs & Chicks®'],
        'Pre-A1 Starters' => ['idnumber' => 'starters', 'name' => 'Pre-A1 Starters®'],
        'A1 Movers' => ['idnumber' => 'movers', 'name' => 'A1-Movers®'],
        'A2 Flyers' => ['idnumber' => 'A2 Flyers', 'name' => 'A2 Flyers'],
        'A2 KET' => ['idnumber' => 'A2 KET', 'name' => 'A2 KET'],
        'B1 PET' => ['idnumber' => 'pet', 'name' => 'B1 PET®'],
        'B2+ IELTS' => ['idnumber' => 'B2+ IELTS', 'name' => 'B2+ IELTS'],
    ];

    /** Return the established cohort identity for a canonical SIS level. */
    public static function for_level(string $level): array {
        if (!isset(self::LEVELS[$level])) {
            throw new \coding_exception('cohort_mapping_not_found');
        }
        return self::LEVELS[$level];
    }

    /** Resolve the established course ID number for a SIS level. */
    public static function course_idnumber(string $level): string {
        return $level === 'Pre-A1 Starters' ? 'starters' : $level;
    }

    /** Convert a legacy level-label removal payload to the established identity. */
    public static function for_removal(string $idnumber, string $name): array {
        if (isset(self::LEVELS[$idnumber]) && $name === $idnumber) {
            return self::LEVELS[$idnumber];
        }
        return ['idnumber' => $idnumber, 'name' => $name];
    }
}
