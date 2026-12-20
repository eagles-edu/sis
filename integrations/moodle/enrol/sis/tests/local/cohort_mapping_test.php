<?php

namespace enrol_sis\local;

use advanced_testcase;

/** Covers canonical SIS level mapping to established Moodle cohort identities. */
final class cohort_mapping_test extends advanced_testcase {
    public function test_maps_every_canonical_level_to_its_existing_cohort(): void {
        $expected = [
            'Eggs & Chicks' => ['idnumber' => 'eggschicks', 'name' => 'Pre-A1 Eggs & Chicks®'],
            'Pre-A1 Starters' => ['idnumber' => 'starters', 'name' => 'Pre-A1 Starters®'],
            'A1 Movers' => ['idnumber' => 'movers', 'name' => 'A1-Movers®'],
            'A2 Flyers' => ['idnumber' => 'flyers', 'name' => 'A2 Flyers'],
            'A2 KET' => ['idnumber' => 'ket', 'name' => 'A2 KET'],
            'B1 PET' => ['idnumber' => 'pet', 'name' => 'B1 PET®'],
            'B2+ IELTS' => ['idnumber' => 'ielts', 'name' => 'B2+ IELTS'],
        ];
        foreach ($expected as $level => $identity) {
            $this->assertSame($identity, cohort_mapping::for_level($level));
        }
    }

    public function test_rejects_a_level_without_an_explicit_mapping(): void {
        $this->expectException(\coding_exception::class);
        cohort_mapping::for_level('Unconfigured Level');
    }

    public function test_course_idnumber_keeps_the_established_starters_identity(): void {
        $this->assertSame('eggschicks', cohort_mapping::course_idnumber('Eggs & Chicks'));
        $this->assertSame('starters', cohort_mapping::course_idnumber('Pre-A1 Starters'));
        $this->assertSame('A1 Movers', cohort_mapping::course_idnumber('A1 Movers'));
        $this->assertSame('A2 Flyers', cohort_mapping::course_idnumber('A2 Flyers'));
        $this->assertSame('A2 KET', cohort_mapping::course_idnumber('A2 KET'));
        $this->assertSame('B1 PET', cohort_mapping::course_idnumber('B1 PET'));
        $this->assertSame('B2+ IELTS', cohort_mapping::course_idnumber('B2+ IELTS'));
    }

    public function test_resolves_export_cohort_ids_to_their_sis_levels(): void {
        $this->assertSame('A2 Flyers', cohort_mapping::level_for_idnumber('flyers'));
        $this->assertSame('A2 KET', cohort_mapping::level_for_idnumber('ket'));
        $this->assertSame('B1 PET', cohort_mapping::level_for_idnumber('pet'));
    }

    public function test_legacy_unenrollment_level_uses_the_existing_cohort_identity(): void {
        $this->assertSame(
            ['idnumber' => 'movers', 'name' => 'A1-Movers®'],
            cohort_mapping::for_removal('A1 Movers', 'A1 Movers')
        );
    }
}
