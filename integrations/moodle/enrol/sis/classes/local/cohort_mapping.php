<?php

namespace enrol_sis\local;

defined('MOODLE_INTERNAL') || die();

/** Maps canonical SIS levels to the exact cohorts already established in Moodle. */
class cohort_mapping {
    private const LEVELS = [
        'Eggs & Chicks' => ['idnumber' => 'eggschicks', 'name' => 'Pre-A1 Eggs & Chicks®'],
        'Pre-A1 Starters' => ['idnumber' => 'starters', 'name' => 'Pre-A1 Starters®'],
        'A1 Movers' => ['idnumber' => 'movers', 'name' => 'A1-Movers®'],
        'A2 Flyers' => ['idnumber' => 'flyers', 'name' => 'A2 Flyers'],
        'A2 KET' => ['idnumber' => 'ket', 'name' => 'A2 KET'],
        'B1 PET' => ['idnumber' => 'pet', 'name' => 'B1 PET®'],
        'B2+ IELTS' => ['idnumber' => 'ielts', 'name' => 'B2+ IELTS'],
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
        $courses = [
            'Eggs & Chicks' => 'eggschicks',
            'Pre-A1 Starters' => 'starters',
            'A1 Movers' => 'A1 Movers',
            'A2 Flyers' => 'A2 Flyers',
            'A2 KET' => 'A2 KET',
            'B1 PET' => 'B1 PET',
            'B2+ IELTS' => 'B2+ IELTS',
        ];
        if (!isset($courses[$level])) {
            throw new \coding_exception('course_mapping_not_found');
        }
        return $courses[$level];
    }

    /** Resolve the canonical SIS level encoded in the Moodle cohort field. */
    public static function level_for_idnumber(string $idnumber): string {
        foreach (self::LEVELS as $level => $identity) {
            if ($identity['idnumber'] === $idnumber) {
                return $level;
            }
        }
        throw new \coding_exception('cohort_mapping_not_found');
    }

    /** Convert a legacy level-label removal payload to the established identity. */
    public static function for_removal(string $idnumber, string $name): array {
        if (isset(self::LEVELS[$idnumber]) && $name === $idnumber) {
            return self::LEVELS[$idnumber];
        }
        return ['idnumber' => $idnumber, 'name' => $name];
    }
}
