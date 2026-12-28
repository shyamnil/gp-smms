<?php

namespace Database\Seeders;

use App\Services\DocumentService;
use App\Services\PdfService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * DEVELOPMENT / TEST DATA ONLY.
 * Every record created here is sample data for demonstration and testing.
 * It is not an official Government of West Bengal record.
 */
class GpSmmsSeeder extends Seeder
{
    private array $docCache = [];
    private array $gpSeq = [];
    private array $woSeq = [];
    private array $irSeq = [];

    public function run(): void
    {
        $now = now();
        $password = Hash::make('Wb@123456');

        /* ---------- Roles, permissions ---------- */
        $roles = [
            ['name' => 'super_admin', 'label' => 'Super Admin', 'level' => 1],
            ['name' => 'state_admin', 'label' => 'State Admin', 'level' => 2],
            ['name' => 'district_admin', 'label' => 'District Admin', 'level' => 3],
            ['name' => 'subdivision_admin', 'label' => 'Sub-Division Admin', 'level' => 4],
            ['name' => 'block_admin', 'label' => 'Block Admin', 'level' => 5],
            ['name' => 'gp_admin', 'label' => 'GP Admin', 'level' => 6],
            ['name' => 'inspection_user', 'label' => 'Inspection User', 'level' => 7],
        ];
        $roleIds = [];
        foreach ($roles as $r) $roleIds[$r['name']] = DB::table('roles')->insertGetId($r + ['created_at' => $now, 'updated_at' => $now]);

        $permissions = [
            'users.manage' => 'Create and manage users', 'plans.approve' => 'Approve annual plans', 'supplementary.verify' => 'Verify supplementary plans',
            'supplementary.recommend' => 'Recommend supplementary plans', 'supplementary.approve' => 'Give final supplementary approval', 'technical.approve' => 'Approve technical estimates',
            'work_order.submit' => 'Submit work orders', 'inspection.generate' => 'Generate inspection requests', 'inspection.assign' => 'Assign inspection officers',
            'inspection.perform' => 'Perform inspections', 'inspection.review' => 'Review inspection reports', 'finance.manage' => 'Record receipts and allocations',
            'finance.bill' => 'Submit final bills', 'finance.pay' => 'Process payments', 'reports.download' => 'Download reports', 'settings.manage' => 'Configure system settings',
        ];
        $permIds = [];
        foreach ($permissions as $name => $label) $permIds[$name] = DB::table('permissions')->insertGetId(['name' => $name, 'label' => $label, 'created_at' => $now, 'updated_at' => $now]);
        $matrix = [
            'super_admin' => array_keys($permissions),
            'state_admin' => array_keys($permissions),
            'district_admin' => ['users.manage', 'supplementary.approve', 'technical.approve', 'inspection.generate', 'inspection.assign', 'inspection.review', 'finance.pay', 'reports.download', 'plans.approve', 'work_order.submit'],
            'subdivision_admin' => ['users.manage', 'plans.approve', 'supplementary.verify', 'technical.approve', 'inspection.generate', 'inspection.assign', 'inspection.review', 'finance.pay', 'reports.download', 'work_order.submit'],
            'block_admin' => ['users.manage', 'plans.approve', 'supplementary.recommend', 'technical.approve', 'work_order.submit', 'inspection.generate', 'inspection.assign', 'inspection.review', 'finance.pay', 'reports.download'],
            'gp_admin' => ['plans.approve', 'work_order.submit', 'inspection.generate', 'finance.manage', 'finance.bill', 'reports.download'],
            'inspection_user' => ['inspection.perform'],
        ];
        foreach ($matrix as $role => $perms) foreach ($perms as $p) DB::table('role_permissions')->insert(['role_id' => $roleIds[$role], 'permission_id' => $permIds[$p]]);

        /* ---------- Hierarchy ---------- */
        $stateId = DB::table('states')->insertGetId(['name' => 'West Bengal', 'code' => 'WB', 'created_at' => $now, 'updated_at' => $now]);
        $districts = [];
        foreach ([['PUR', 'Purba Medinipur'], ['HUG', 'Hooghly']] as [$code, $name]) $districts[$code] = DB::table('districts')->insertGetId(['state_id' => $stateId, 'name' => $name, 'code' => $code, 'created_at' => $now, 'updated_at' => $now]);
        $subs = [];
        foreach ([['PUR-TAM', 'Tamluk', 'PUR'], ['HUG-ARA', 'Arambagh', 'HUG']] as [$code, $name, $d]) $subs[$code] = DB::table('subdivisions')->insertGetId(['district_id' => $districts[$d], 'name' => $name, 'code' => $code, 'created_at' => $now, 'updated_at' => $now]);
        $blocks = [];
        foreach ([['PUR-TAM-1', 'Tamluk', 'PUR-TAM', 'PUR'], ['PUR-TAM-2', 'Sahid Matangini', 'PUR-TAM', 'PUR'], ['HUG-ARA-1', 'Arambagh', 'HUG-ARA', 'HUG']] as [$code, $name, $s, $d]) $blocks[$code] = DB::table('blocks')->insertGetId(['subdivision_id' => $subs[$s], 'district_id' => $districts[$d], 'name' => $name, 'code' => $code, 'created_at' => $now, 'updated_at' => $now]);

        $gpDefs = [
            'PUR-TAM-1-01' => ['Srirampur', 'PUR-TAM-1', 'PUR-TAM', 'PUR', 28450, 22.3010, 87.9210],
            'PUR-TAM-1-02' => ['Nandakumar', 'PUR-TAM-1', 'PUR-TAM', 'PUR', 31200, 22.3190, 87.8950],
            'PUR-TAM-2-01' => ['Basudevpur', 'PUR-TAM-2', 'PUR-TAM', 'PUR', 26780, 22.2780, 87.9580],
            'PUR-TAM-2-02' => ['Kola', 'PUR-TAM-2', 'PUR-TAM', 'PUR', 24310, 22.2600, 87.9350],
            'HUG-ARA-1-01' => ['Gourhati', 'HUG-ARA-1', 'HUG-ARA', 'HUG', 30120, 22.8790, 87.7830],
            'HUG-ARA-1-02' => ['Tirol', 'HUG-ARA-1', 'HUG-ARA', 'HUG', 22940, 22.9020, 87.7640],
        ];
        $gps = [];
        foreach ($gpDefs as $code => [$name, $b, $s, $d, $pop, $lat, $lng]) {
            $gps[$code] = DB::table('gram_panchayats')->insertGetId(['block_id' => $blocks[$b], 'subdivision_id' => $subs[$s], 'district_id' => $districts[$d], 'name' => $name, 'code' => $code, 'population' => $pop, 'created_at' => $now, 'updated_at' => $now]);
            DB::table('gp_profiles')->insert(['gp_id' => $gps[$code], 'contact_person' => 'Sri ' . ['Anup Das', 'Mitali Roy', 'Sujata Patra', 'Rafikul Islam', 'Pradip Maity', 'Sanjib Koley'][array_search($code, array_keys($gpDefs), true)], 'mobile' => '90000010' . str_pad((string) array_search($code, array_keys($gpDefs), true), 2, '0', STR_PAD_LEFT), 'alt_mobile' => null, 'email' => strtolower(str_replace('-', '', $code)) . '@gp.wb.demo', 'office_contact' => '03228-2000' . array_search($code, array_keys($gpDefs), true), 'created_at' => $now, 'updated_at' => $now]);
        }
        $gp = fn (string $key) => $gps[$key];
        $gpInfo = fn (string $key) => (object) ['id' => $gps[$key], 'code' => $key, 'name' => $gpDefs[$key][0]];

        /* ---------- Financial years and funds ---------- */
        $fyIds = [];
        foreach ([['2024-25', '2024-04-01', '2025-03-31', 0], ['2025-26', '2025-04-01', '2026-03-31', 0], ['2026-27', '2026-04-01', '2027-03-31', 1]] as $fy) $fyIds[$fy[0]] = DB::table('financial_years')->insertGetId(['name' => $fy[0], 'starts_on' => $fy[1], 'ends_on' => $fy[2], 'is_active' => $fy[3], 'created_at' => $now, 'updated_at' => $now]);
        $fy26 = $fyIds['2026-27']; $fy25 = $fyIds['2025-26'];
        $fundDefs = [
            'FC15' => ['15th Finance Commission Grant', 'Finance Commission', 'Government of India'],
            'SFC' => ['State Finance Commission Grant', 'State', 'Government of West Bengal'],
            'MGNREGA' => ['MGNREGA', 'Central', 'Ministry of Rural Development, Government of India'],
            'PMGSY' => ['Pradhan Mantri Gram Sadak Yojana', 'Central', 'Ministry of Rural Development, Government of India'],
        ];
        $funds = [];
        foreach ($fundDefs as $code => [$name, $type, $source]) $funds[$code] = DB::table('funds')->insertGetId(['name' => $name, 'code' => $code, 'fund_type' => $type, 'source' => $source, 'description' => 'Development / test data fund', 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);

        /* ---------- Users (one or more for every role) ---------- */
        $users = [];
        $createUser = function (string $key, string $name, string $email, string $role, array $geo = [], string $designation = '', string $mobile = '9876500000') use (&$users, $roleIds, $stateId, $password, $now, $blocks, $subs, $districts, $gps, $gpDefs) {
            $geo = array_merge(['district_id' => null, 'subdivision_id' => null, 'block_id' => null, 'gp_id' => null], $geo);
            $id = DB::table('users')->insertGetId([
                'name' => $name, 'email' => $email, 'employee_code' => 'WB-' . strtoupper(str_replace(['.', '_'], '-', explode('@', $email)[0])), 'password' => $password,
                'role_id' => $roleIds[$role], 'state_id' => $stateId, 'district_id' => $geo['district_id'], 'subdivision_id' => $geo['subdivision_id'], 'block_id' => $geo['block_id'], 'gp_id' => $geo['gp_id'],
                'designation' => $designation, 'mobile' => $mobile, 'is_active' => 1, 'must_change_password' => 0, 'created_at' => $now, 'updated_at' => $now,
            ]);
            DB::table('user_roles')->insert(['user_id' => $id, 'role_id' => $roleIds[$role], 'start_date' => '2026-05-01', 'is_primary' => 1, 'created_at' => $now, 'updated_at' => $now]);
            DB::table('user_offices')->insert(['user_id' => $id, 'office_level' => $role, 'office_id' => $geo['gp_id'] ?? $geo['block_id'] ?? $geo['subdivision_id'] ?? $geo['district_id'] ?? $stateId, 'office_name' => $geo['gp_id'] ? $gpDefs[array_search($geo['gp_id'], $gps, true)][0] . ' Gram Panchayat' : 'Government of West Bengal', 'created_at' => $now, 'updated_at' => $now]);
            $users[$key] = $id;
        };
        $createUser('super', 'Sri Abhijit Sen', 'superadmin@wb.gov.in', 'super_admin', [], 'Special Secretary, IT & e-Governance', '9876500001');
        $createUser('state', 'Smt. Rina Mukherjee', 'state@wb.gov.in', 'state_admin', [], 'Deputy Secretary, Panchayats and Rural Development', '9876500002');
        $createUser('dist_pur', 'Sri Debashis Maity', 'district.pur@wb.gov.in', 'district_admin', ['district_id' => $districts['PUR']], 'District Panchayat & Rural Development Officer, Purba Medinipur', '9876500003');
        $createUser('dist_hug', 'Sri Arindam Chatterjee', 'district.hug@wb.gov.in', 'district_admin', ['district_id' => $districts['HUG']], 'District Panchayat & Rural Development Officer, Hooghly', '9876500004');
        $createUser('sd_tam', 'Smt. Aparna Ghosh', 'sd.tamluk@wb.gov.in', 'subdivision_admin', ['district_id' => $districts['PUR'], 'subdivision_id' => $subs['PUR-TAM']], 'Block Development Officer (In-charge), Tamluk Sub-Division', '9876500005');
        $createUser('sd_ara', 'Sri Subhankar Dutta', 'sd.arambagh@wb.gov.in', 'subdivision_admin', ['district_id' => $districts['HUG'], 'subdivision_id' => $subs['HUG-ARA']], 'Block Development Officer (In-charge), Arambagh Sub-Division', '9876500006');
        $createUser('block_tam', 'Sri Pradip Hait', 'block.tamluk@wb.gov.in', 'block_admin', ['district_id' => $districts['PUR'], 'subdivision_id' => $subs['PUR-TAM'], 'block_id' => $blocks['PUR-TAM-1']], 'Block Development Officer, Tamluk', '9876500007');
        $createUser('block_mat', 'Smt. Sangita Bera', 'block.matangini@wb.gov.in', 'block_admin', ['district_id' => $districts['PUR'], 'subdivision_id' => $subs['PUR-TAM'], 'block_id' => $blocks['PUR-TAM-2']], 'Block Development Officer, Sahid Matangini', '9876500008');
        $createUser('block_ara', 'Sri Nirmal Pradhan', 'block.arambagh@wb.gov.in', 'block_admin', ['district_id' => $districts['HUG'], 'subdivision_id' => $subs['HUG-ARA'], 'block_id' => $blocks['HUG-ARA-1']], 'Block Development Officer, Arambagh', '9876500009');
        $createUser('gp_sri', 'Sri Kanchan Adhikary', 'gp.srirampur@wb.gov.in', 'gp_admin', ['district_id' => $districts['PUR'], 'subdivision_id' => $subs['PUR-TAM'], 'block_id' => $blocks['PUR-TAM-1'], 'gp_id' => $gps['PUR-TAM-1-01']], 'Executive Assistant / GP Secretary, Srirampur', '9876500010');
        $createUser('gp_nan', 'Sri Tanmoy Pramanik', 'gp.nandakumar@wb.gov.in', 'gp_admin', ['district_id' => $districts['PUR'], 'subdivision_id' => $subs['PUR-TAM'], 'block_id' => $blocks['PUR-TAM-1'], 'gp_id' => $gps['PUR-TAM-1-02']], 'Executive Assistant / GP Secretary, Nandakumar', '9876500011');
        $createUser('gp_bas', 'Smt. Chaitali Das', 'gp.basudevpur@wb.gov.in', 'gp_admin', ['district_id' => $districts['PUR'], 'subdivision_id' => $subs['PUR-TAM'], 'block_id' => $blocks['PUR-TAM-2'], 'gp_id' => $gps['PUR-TAM-2-01']], 'Executive Assistant / GP Secretary, Basudevpur', '9876500012');
        $createUser('gp_kola', 'Sri Uttam Samanta', 'gp.kola@wb.gov.in', 'gp_admin', ['district_id' => $districts['PUR'], 'subdivision_id' => $subs['PUR-TAM'], 'block_id' => $blocks['PUR-TAM-2'], 'gp_id' => $gps['PUR-TAM-2-02']], 'Executive Assistant / GP Secretary, Kola', '9876500013');
        $createUser('gp_gour', 'Sri Amitava Santra', 'gp.gourhati@wb.gov.in', 'gp_admin', ['district_id' => $districts['HUG'], 'subdivision_id' => $subs['HUG-ARA'], 'block_id' => $blocks['HUG-ARA-1'], 'gp_id' => $gps['HUG-ARA-1-01']], 'Executive Assistant / GP Secretary, Gourhati', '9876500014');
        $createUser('gp_tirol', 'Smt. Rupa Malik', 'gp.tirol@wb.gov.in', 'gp_admin', ['district_id' => $districts['HUG'], 'subdivision_id' => $subs['HUG-ARA'], 'block_id' => $blocks['HUG-ARA-1'], 'gp_id' => $gps['HUG-ARA-1-02']], 'Executive Assistant / GP Secretary, Tirol', '9876500015');
        $createUser('insp_sd_tam', 'Sri Saikat Bhowmik', 'inspector.sd.tamluk@wb.gov.in', 'inspection_user', ['district_id' => $districts['PUR'], 'subdivision_id' => $subs['PUR-TAM']], 'Assistant Engineer (Inspection), Tamluk Sub-Division', '9876500016');
        $createUser('insp_blk_tam', 'Sri Mithun Sasmal', 'inspector.block.tamluk@wb.gov.in', 'inspection_user', ['district_id' => $districts['PUR'], 'subdivision_id' => $subs['PUR-TAM'], 'block_id' => $blocks['PUR-TAM-1']], 'Panchayat Samiti Engineer, Tamluk Block', '9876500017');
        $createUser('insp_sd_ara', 'Sri Koushik Roy', 'inspector.sd.arambagh@wb.gov.in', 'inspection_user', ['district_id' => $districts['HUG'], 'subdivision_id' => $subs['HUG-ARA']], 'Assistant Engineer (Inspection), Arambagh Sub-Division', '9876500018');
        $createUser('insp_blk_ara', 'Sri Bappa Bag', 'inspector.block.arambagh@wb.gov.in', 'inspection_user', ['district_id' => $districts['HUG'], 'subdivision_id' => $subs['HUG-ARA'], 'block_id' => $blocks['HUG-ARA-1']], 'Panchayat Samiti Engineer, Arambagh Block', '9876500019');

        /* ---------- Sansads, members, staff ---------- */
        $sansads = [];
        $memberNames = ['Anup Das', 'Mitali Roy', 'Sujata Patra', 'Rafikul Islam', 'Pradip Maity', 'Sanjib Koley', 'Kabita Bera', 'Sk. Jamir Hossain', 'Sumitra Jana', 'Ashim Dolai', 'Rina Samanta', 'Biswajit Pradhan', 'Mamata Santra', 'Dulal Murmu', 'Dipa Adhikari', 'Sailen Mondal', 'Tapasi Ghosh', 'Narayan Malik', 'Sipra Das', 'Bhola Nath Patra'];
        $mi = 0;
        foreach ($gps as $code => $gpId) {
            $count = $code === 'PUR-TAM-1-01' ? 4 : 3;
            $names = ['Uttar Para', 'Madhya Para', 'Dakshin Para', 'Purba Para'];
            for ($n = 1; $n <= $count; $n++) {
                $sid = DB::table('sansads')->insertGetId(['gp_id' => $gpId, 'number' => $n, 'name' => $gpDefs[$code][0] . ' – ' . $names[$n - 1] . ' (Sansad ' . ['I', 'II', 'III', 'IV'][$n - 1] . ')', 'population' => 5400 + $n * 730 + $mi * 17, 'created_at' => $now, 'updated_at' => $now]);
                $sansads[$code][$n] = $sid;
                DB::table('sansad_members')->insert(['sansad_id' => $sid, 'name' => $memberNames[$mi % count($memberNames)], 'designation' => 'Sansad Pradhan', 'mobile' => null, 'gender' => $mi % 2 ? 'Female' : 'Male', 'ward_no' => (string) $n, 'created_at' => $now, 'updated_at' => $now]); $mi++;
                DB::table('sansad_members')->insert(['sansad_id' => $sid, 'name' => $memberNames[$mi % count($memberNames)], 'designation' => 'Sansad Member', 'mobile' => null, 'gender' => $mi % 2 ? 'Male' : 'Female', 'ward_no' => (string) $n, 'created_at' => $now, 'updated_at' => $now]); $mi++;
            }
            foreach ([['Sri Sujoy Barman', 'GP Secretary'], ['Smt. Keya Rani Das', 'Gram Rojgar Sahayak'], ['Sri Bikash Halder', 'Data Entry Operator']] as $i => $st) {
                DB::table('staff')->insert(['gp_id' => $gpId, 'name' => $st[0], 'designation' => $st[1], 'mobile' => '90000020' . $mi, 'email' => null, 'employee_code' => 'STAFF-' . $gpId . '-' . ($i + 1), 'created_at' => $now, 'updated_at' => $now]);
                $mi++;
            }
        }

        /* ---------- Demo PDF documents ---------- */
        $doc = function (string $key, string $title, string $category) use (&$docCache) {
            if (isset($docCache[$key])) return $docCache[$key];
            $html = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font-family:"DejaVu Sans",sans-serif;padding:40px;color:#1f2937}h1{color:#14532d;font-size:18px;text-align:center} p{font-size:11px;line-height:1.7}.test{margin-top:24px;padding:10px;border:1px solid #f59e0b;background:#fffbeb;color:#b45309;font-size:9px}</style></head><body><h1>GOVERNMENT OF WEST BENGAL</h1><p style="text-align:center;font-weight:bold">Panchayats and Rural Development Department</p><hr><h2 style="text-align:center;font-size:14px">' . e($title) . '</h2><p>This is a system-generated sample document for the GP-SMMS development and test environment. It demonstrates secure document upload, storage and download. It is not an official government order.</p><div class="test">TEST DATA – NOT A GOVERNMENT RECORD · Generated ' . now()->format('d-m-Y H:i') . '</div></body></html>';
            $pdf = PdfService::make('pdf.raw', ['html' => $html])->output();
            $docCache[$key] = DocumentService::storeContents($pdf, $title, $category, null);
            return $docCache[$key];
        };

        /* ---------- Budgets, receipts, allocations ---------- */
        $budgetMap = [
            'PUR-TAM-1-01' => ['FC15' => 1800000, 'SFC' => 900000, 'MGNREGA' => 1200000, 'PMGSY' => 600000],
            'PUR-TAM-1-02' => ['FC15' => 1600000, 'SFC' => 850000, 'MGNREGA' => 1100000, 'PMGSY' => 800000],
            'PUR-TAM-2-01' => ['FC15' => 1450000, 'SFC' => 780000, 'MGNREGA' => 950000],
            'PUR-TAM-2-02' => ['FC15' => 1300000, 'SFC' => 700000, 'MGNREGA' => 900000, 'PMGSY' => 750000],
            'HUG-ARA-1-01' => ['FC15' => 1700000, 'SFC' => 920000, 'MGNREGA' => 1050000, 'PMGSY' => 1000000],
            'HUG-ARA-1-02' => ['FC15' => 1350000, 'SFC' => 760000, 'MGNREGA' => 880000, 'PMGSY' => 500000],
        ];
        foreach ($budgetMap as $gpCode => $fundMap) {
            $i = 0; $sanctionDoc = $doc('budget-sanction-' . $gpCode, 'Budget Sanction Order – ' . $gpDefs[$gpCode][0] . ' Gram Panchayat (2026-27)', 'budget-sanctions');
            foreach ($fundMap as $fundCode => $amount) {
                $i++;
                DB::table('budgets')->insert(['gp_id' => $gps[$gpCode], 'financial_year_id' => $fy26, 'fund_id' => $funds[$fundCode], 'amount' => $amount, 'sanction_number' => 'WB/GP/' . $gpCode . '/' . $fundCode . '/26-27/' . str_pad((string) $i, 2, '0', STR_PAD_LEFT), 'sanction_date' => '2026-04-08', 'sanction_document_id' => $sanctionDoc, 'remarks' => 'Approved in the Gram Panchayat budget meeting (sample data).', 'created_by' => $users['gp_sri'], 'created_at' => $now, 'updated_at' => $now]);
            }
        }
        foreach (['FC15' => 1500000, 'SFC' => 800000] as $fundCode => $amount) DB::table('budgets')->insert(['gp_id' => $gps['PUR-TAM-1-01'], 'financial_year_id' => $fy25, 'fund_id' => $funds[$fundCode], 'amount' => $amount, 'sanction_number' => 'WB/GP/PUR-TAM-1-01/' . $fundCode . '/25-26/01', 'sanction_date' => '2025-04-10', 'sanction_document_id' => $doc('budget-sanction-2526', 'Budget Sanction Order – Srirampur GP (2025-26)', 'budget-sanctions'), 'remarks' => 'Previous year budget (sample data).', 'created_by' => $users['gp_sri'], 'created_at' => $now, 'updated_at' => $now]);

        $receiptMap = [
            'PUR-TAM-1-01' => ['FC15' => 1500000, 'SFC' => 700000, 'MGNREGA' => 900000, 'PMGSY' => 450000],
            'PUR-TAM-1-02' => ['FC15' => 1300000, 'SFC' => 600000, 'MGNREGA' => 800000, 'PMGSY' => 500000],
            'PUR-TAM-2-01' => ['FC15' => 1200000, 'SFC' => 550000, 'MGNREGA' => 700000],
            'PUR-TAM-2-02' => ['FC15' => 1100000, 'SFC' => 500000, 'MGNREGA' => 650000, 'PMGSY' => 400000],
            'HUG-ARA-1-01' => ['FC15' => 1400000, 'SFC' => 650000, 'MGNREGA' => 800000, 'PMGSY' => 600000],
            'HUG-ARA-1-02' => ['FC15' => 1000000, 'SFC' => 500000, 'MGNREGA' => 600000, 'PMGSY' => 300000],
        ];
        $receiptDates = ['FC15' => '2026-04-18', 'SFC' => '2026-05-14', 'MGNREGA' => '2026-06-05', 'PMGSY' => '2026-07-02'];
        $ri = 0;
        foreach ($receiptMap as $gpCode => $fundMap) {
            foreach ($fundMap as $fundCode => $amount) {
                $ri++;
                $gpU = array_search($gpCode, array_keys($gpDefs), true);
                $gpUserKey = ['gp_sri', 'gp_nan', 'gp_bas', 'gp_kola', 'gp_gour', 'gp_tirol'][$gpU];
                DB::table('fund_receipts')->insert(['gp_id' => $gps[$gpCode], 'financial_year_id' => $fy26, 'fund_id' => $funds[$fundCode], 'amount' => $amount, 'received_date' => $receiptDates[$fundCode], 'reference_number' => 'RCPT/' . $gpCode . '/' . $fundCode . '/26-27/' . str_pad((string) $ri, 3, '0', STR_PAD_LEFT), 'source' => $fundDefs[$fundCode][2], 'remarks' => 'Sample fund receipt.', 'created_by' => $users[$gpUserKey], 'created_at' => $now, 'updated_at' => $now]);
            }
        }
        foreach (['FC15' => 1400000, 'SFC' => 650000] as $fundCode => $amount) DB::table('fund_receipts')->insert(['gp_id' => $gps['PUR-TAM-1-01'], 'financial_year_id' => $fy25, 'fund_id' => $funds[$fundCode], 'amount' => $amount, 'received_date' => '2025-05-20', 'reference_number' => 'RCPT/PUR-TAM-1-01/' . $fundCode . '/25-26/001', 'source' => $fundDefs[$fundCode][2], 'remarks' => 'Previous year sample receipt.', 'created_by' => $users['gp_sri'], 'created_at' => $now, 'updated_at' => $now]);
        foreach ([['FC15', 200000, '2026-04-25'], ['SFC', 100000, '2026-05-22']] as $i => [$fundCode, $amount, $date]) DB::table('fund_allocations')->insert(['gp_id' => $gps['PUR-TAM-1-01'], 'financial_year_id' => $fy26, 'fund_id' => $funds[$fundCode], 'amount' => $amount, 'allocation_date' => $date, 'reference_number' => 'ALLOC/PUR-TAM-1-01/' . $fundCode . '/26-27/00' . ($i + 1), 'remarks' => 'Sample fund allocation.', 'created_by' => $users['block_tam'], 'created_at' => $now, 'updated_at' => $now]);

        // Sync finance ledger for receipts and allocations.
        foreach (DB::table('fund_receipts')->get() as $r) DB::table('financial_transactions')->insert(['gp_id' => $r->gp_id, 'financial_year_id' => $r->financial_year_id, 'fund_id' => $r->fund_id, 'activity_id' => null, 'type' => 'Receipt', 'amount' => $r->amount, 'transaction_date' => $r->received_date, 'reference_number' => $r->reference_number, 'remarks' => $r->remarks, 'created_by' => $r->created_by, 'created_at' => $now]);
        foreach (DB::table('fund_allocations')->get() as $a) DB::table('financial_transactions')->insert(['gp_id' => $a->gp_id, 'financial_year_id' => $a->financial_year_id, 'fund_id' => $a->fund_id, 'activity_id' => null, 'type' => 'Allocation', 'amount' => $a->amount, 'transaction_date' => $a->allocation_date, 'reference_number' => $a->reference_number, 'remarks' => $a->remarks, 'created_by' => $a->created_by, 'created_at' => $now]);

        /* ---------- Activities ---------- */
        $chain = ['Draft', 'Plan Pending', 'Plan Approved', 'Technical Approved', 'Administrative Approval Pending', 'Work Ongoing', 'Work Completed', 'Inspection Pending', 'Inspection Completed', 'Final Bill Submitted', 'Payment Processed'];
        $approvedStatuses = ['Plan Approved', 'Technical Approved', 'Administrative Approval Pending', 'Work Ongoing', 'Work Completed', 'Inspection Pending', 'Inspection Completed', 'Final Bill Submitted', 'Payment Processed', 'Abandoned'];
        $techStatuses = ['Technical Approved', 'Administrative Approval Pending', 'Work Ongoing', 'Work Completed', 'Inspection Pending', 'Inspection Completed', 'Final Bill Submitted', 'Payment Processed'];
        $woStatuses = ['Work Ongoing', 'Work Completed', 'Inspection Pending', 'Inspection Completed', 'Final Bill Submitted', 'Payment Processed'];
        $gpUserKey = ['PUR-TAM-1-01' => 'gp_sri', 'PUR-TAM-1-02' => 'gp_nan', 'PUR-TAM-2-01' => 'gp_bas', 'PUR-TAM-2-02' => 'gp_kola', 'HUG-ARA-1-01' => 'gp_gour', 'HUG-ARA-1-02' => 'gp_tirol'];

        $createActivity = function (array $o) use (&$gpSeq, &$woSeq, $gps, $gpDefs, $funds, $fy26, $fyIds, $sansads, $users, $gpUserKey, $doc, $chain, $approvedStatuses, $techStatuses, $woStatuses, $now) {
            $gpCode = $o['gp']; $gpId = $gps[$gpCode]; $fyId = $fyIds[$o['fy'] ?? '2026-27']; $fyShort = str_replace('-', '', $o['fy'] ?? '2026-27');
            $short = str_replace('-', '', $gpCode);
            $prefix = "WB-{$short}-{$fyShort}-";
            $gpSeq[$gpCode] = ($gpSeq[$gpCode] ?? 0) + 1;
            $code = $prefix . str_pad((string) $gpSeq[$gpCode], 3, '0', STR_PAD_LEFT);
            while (DB::table('activities')->where('activity_code', $code)->exists()) { $gpSeq[$gpCode]++; $code = $prefix . str_pad((string) $gpSeq[$gpCode], 3, '0', STR_PAD_LEFT); }
            $status = $o['status'];
            $id = DB::table('activities')->insertGetId([
                'gp_id' => $gpId, 'financial_year_id' => $fyId, 'fund_id' => $funds[$o['fund']], 'sansad_id' => $sansads[$gpCode][$o['sansad'] ?? 1] ?? null,
                'activity_code' => $code, 'name' => $o['name'], 'description' => $o['desc'] ?? 'Sample activity for development and testing.', 'plan_type' => $o['plan_type'] ?? 'Annual',
                'scheme_category' => $o['category'], 'estimated_amount' => $o['amount'], 'location' => $o['location'] ?? ($gpDefs[$gpCode][0] . ' Gram Panchayat, ' . $o['sansad_name'] ?? 'Sansad ' . ($o['sansad'] ?? 1)),
                'latitude' => $o['lat'], 'longitude' => $o['lng'], 'beneficiary_details' => $o['beneficiary'] ?? 'Approx. ' . (120 + ($gpSeq[$gpCode] * 17)) . ' households of the Sansad (sample data).',
                'technical_details' => $o['technical'] ?? 'Work as per approved technical estimate and NIT. (sample data)', 'status' => $status, 'supplementary_plan_id' => $o['supplementary_plan_id'] ?? null,
                'is_abandoned' => $status === 'Abandoned' ? 1 : 0, 'abandoned_at' => $status === 'Abandoned' ? '2026-08-12 11:00:00' : null, 'created_by' => $users[$gpUserKey[$gpCode]], 'created_at' => $now, 'updated_at' => $now,
            ]);
            $chainForAct = $status === 'Abandoned' ? array_merge(array_slice($chain, 0, 3), ['Abandoned']) : array_slice($chain, 0, array_search($status, $chain, true) + 1);
            $prev = null; $t = now()->subDays(120);
            foreach ($chainForAct as $s) {
                DB::table('status_transitions')->insert(['activity_id' => $id, 'previous_status' => $prev, 'new_status' => $s, 'user_id' => $users[$gpUserKey[$gpCode]], 'remarks' => $prev === null ? 'Activity created (sample data)' : 'Sample transition to ' . $s, 'document_id' => null, 'created_at' => $t]);
                $prev = $s; $t = $t->copy()->addDays(3);
            }
            if (in_array($status, $approvedStatuses, true)) {
                DB::table('activity_approvals')->insert(['activity_id' => $id, 'financial_year_id' => $fyId, 'approval_type' => $o['approval_type'] ?? ($o['plan_type'] ?? 'Annual'), 'approval_date' => $o['approval_date'] ?? '2026-05-20', 'approval_document_id' => $o['approval_doc'] ?? $doc('plan-approval-' . $gpCode, 'Annual Plan Approval Order – ' . $gpDefs[$gpCode][0] . ' Gram Panchayat (2026-27)', 'plan-approvals'), 'remarks' => 'Approved by the competent authority (sample data).', 'approved_by' => $o['approver'] ?? $users['block_tam'], 'created_at' => $now]);
            }
            if (in_array($status, $techStatuses, true)) {
                DB::table('technical_approvals')->insert(['activity_id' => $id, 'nit_document_id' => $o['nit_doc'] ?? $doc('nit-' . $gpCode, 'Notice Inviting Tender (NIT) – ' . $gpDefs[$gpCode][0] . ' Gram Panchayat', 'technical-nit'), 'estimate_document_id' => $o['estimate_doc'] ?? $doc('estimate-' . $gpCode, 'Technical Estimate – ' . $gpDefs[$gpCode][0] . ' Gram Panchayat', 'technical-estimate'), 'status' => 'Approved', 'remarks' => 'Technical estimate and NIT found in order (sample data).', 'approved_by' => $users[$gpCode === 'HUG-ARA-1-01' || $gpCode === 'HUG-ARA-1-02' ? 'block_ara' : ($gpCode === 'PUR-TAM-2-01' || $gpCode === 'PUR-TAM-2-02' ? 'block_mat' : 'block_tam')], 'approved_at' => now()->subDays(45), 'created_at' => $now, 'updated_at' => $now]);
            }
            if (in_array($status, $woStatuses, true)) {
                $woSeq[$gpCode] = ($woSeq[$gpCode] ?? 0) + 1;
                $seq = $woSeq[$gpCode];
                $woNo = 'WO/' . $gpCode . '/26-27/' . str_pad((string) $seq, 3, '0', STR_PAD_LEFT);
                $woDoc = $doc('wo-' . $gpCode . '-' . $seq, 'Work Order ' . $woNo, 'work-orders');
                $woDate = $o['wo_date'] ?? '2026-06-20';
                $woId = DB::table('work_orders')->insertGetId(['activity_id' => $id, 'gp_id' => $gpId, 'financial_year_id' => $fyId, 'work_order_number' => $woNo, 'work_order_date' => $woDate, 'amount' => $o['amount'], 'document_id' => $woDoc, 'status' => 'Issued', 'created_by' => $users[$gpUserKey[$gpCode]], 'created_at' => $now, 'updated_at' => $now]);
                DB::table('administrative_approvals')->insert(['activity_id' => $id, 'work_order_id' => $woId, 'status' => 'Submitted', 'remarks' => 'Work Order submitted (sample data).', 'submitted_by' => $users[$gpUserKey[$gpCode]], 'submitted_at' => $now->copy()->subDays(40), 'created_at' => $now, 'updated_at' => $now]);
            }
            return $id;
        };

        $gpCoords = [];
        foreach ($gpDefs as $code => $d) $gpCoords[$code] = [$d[5], $d[6]];
        $seedProgress = function (int $activityId, string $gpCode, int $gpAdminId, array $stages) use ($gpCoords, $now) {
            [$baseLat, $baseLng] = $gpCoords[$gpCode];
            foreach ($stages as $i => $st) {
                [$stage, $daysAgo, $isPublic, $verified] = array_merge($st, [true]);
                $lat = $baseLat + 0.00025 + ($i * 0.00007); $lng = $baseLng + 0.00018 - ($i * 0.00005);
                $captured = now()->subDays($daysAgo)->setTime(10 + $i, 15 + $i * 7, 0);
                $pid = DB::table('physical_progress')->insertGetId([
                    'activity_id' => $activityId, 'stage' => $stage, 'status' => $verified ? 'Verified' : 'Pending Verification', 'captured_at' => $captured,
                    'verified_latitude' => $verified ? $lat : null, 'verified_longitude' => $verified ? $lng : null, 'gps_accuracy' => 6.4, 'distance_from_site_m' => $verified ? 14.6 : null,
                    'device_id' => 'DEMO-GEOTRACK-01', 'uploaded_by' => $gpAdminId, 'is_verified' => $verified ? 1 : 0, 'verified_by' => null, 'verified_at' => $verified ? $captured->copy()->addMinutes(4) : null,
                    'is_public' => $isPublic ? 1 : 0, 'client_uuid' => 'seed-' . $activityId . '-' . strtolower($stage), 'created_at' => $captured,
                ]);
                $file = 'demo/progress/' . strtolower($stage) . '.jpg';
                DB::table('progress_images')->insert(['physical_progress_id' => $pid, 'file_path' => $file, 'original_name' => 'DEMO-' . strtoupper($stage) . '.jpg', 'mime_type' => 'image/jpeg', 'size' => is_file(public_path($file)) ? filesize(public_path($file)) : 0, 'checksum' => is_file(public_path($file)) ? hash_file('sha256', public_path($file)) : null, 'latitude' => $lat, 'longitude' => $lng, 'captured_at' => $captured, 'uploaded_at' => $captured->copy()->addMinutes(4)]);
            }
        };

        $seedInspection = function (int $activityId, string $gpCode, string $type, array $officerKeys, string $finalStatus, string $caUse = '') use (&$irSeq, $gps, $users, $now, $gpDefs) {
            $irSeq[$gpCode] = ($irSeq[$gpCode] ?? 0) + 1;
            $num = 'IR-' . $gpCode . '-26-' . str_pad((string) $irSeq[$gpCode], 3, '0', STR_PAD_LEFT);
            $approved = $finalStatus === 'Approved';
            $reqId = DB::table('inspection_requests')->insertGetId(['request_number' => $num, 'activity_id' => $activityId, 'gp_id' => $gps[$gpCode], 'inspection_type' => $type, 'status' => $approved ? 'Approved' : 'Pending Assignment', 'priority' => 'Normal', 'due_date' => now()->addDays(10)->toDateString(), 'generated_by' => $users['gp_sri'], 'created_at' => $now->copy()->subDays(8), 'updated_at' => $now]);
            if (!$approved) return $reqId;
            $i = 0;
            foreach ($officerKeys as $ok) {
                $i++;
                DB::table('inspection_assignments')->insert(['inspection_request_id' => $reqId, 'officer_id' => $users[$ok], 'role_in_inspection' => $i === 1 ? 'Lead' : 'Joint', 'status' => 'Approved', 'accepted_at' => now()->subDays(7), 'created_at' => now()->subDays(8), 'updated_at' => $now]);
            }
            $iid = DB::table('inspections')->insertGetId(['inspection_request_id' => $reqId, 'activity_id' => $activityId, 'inspected_by' => $users[$officerKeys[0]], 'inspection_date' => now()->subDays(6)->toDateString(), 'result' => 'Satisfactory', 'recommendation' => 'Recommend approval', 'observations' => 'Work measured at site and found as per approved technical estimate. Geo-tagged photographs match the site. (sample inspection)', 'remarks' => 'Recommended for approval. (sample data)', 'latitude' => 22.3012, 'longitude' => 87.9212, 'gps_accuracy' => 7.2, 'started_at' => now()->subDays(6)->setTime(11, 0), 'submitted_at' => now()->subDays(6)->setTime(12, 10), 'status' => 'Approved', 'reviewer_id' => $users['sd_tam'], 'reviewed_at' => now()->subDays(5), 'review_remarks' => 'Inspection report approved. (sample data)', 'created_at' => now()->subDays(8), 'updated_at' => $now]);
            DB::table('inspection_remarks')->insert(['inspection_id' => $iid, 'remark' => 'Site inspected in the presence of GP staff. (sample data)', 'created_by' => $users[$officerKeys[0]], 'created_at' => now()->subDays(6)]);
            return $reqId;
        };

        /* ----- Srirampur GP (PUR-TAM-1-01) ----- */
        $g = 'PUR-TAM-1-01'; [$gl, $gn] = $gpCoords[$g];
        $a1 = $createActivity(['gp' => $g, 'fund' => 'FC15', 'sansad' => 1, 'name' => 'Construction of concrete road from Srirampur Bazaar to Paschim Para', 'category' => 'Roads & Bridges', 'amount' => 850000, 'status' => 'Payment Processed', 'lat' => $gl + 0.0005, 'lng' => $gn + 0.0004, 'location' => 'Srirampur Bazaar to Paschim Para, Sansad I', 'wo_date' => '2026-06-05']);
        $seedProgress($a1, $g, $users['gp_sri'], [['Before', 45, true], ['Ongoing', 25, true], ['Completed', 10, true]]);
        $seedInspection($a1, $g, 'Joint Block and Sub-Division', ['insp_blk_tam', 'insp_sd_tam'], 'Approved');
        $fb1 = DB::table('final_bills')->insertGetId(['activity_id' => $a1, 'gp_id' => $gp($g), 'financial_year_id' => $fy26, 'bill_number' => 'FB/SR/26-27/001', 'amount' => 825000, 'document_id' => $doc('fb-sr-1', 'Final Bill FB/SR/26-27/001 – Concrete road, Srirampur', 'final-bills'), 'status' => 'Verified', 'submitted_by' => $users['gp_sri'], 'submitted_at' => now()->subDays(9), 'verified_by' => $users['block_tam'], 'verified_at' => now()->subDays(6), 'remarks' => 'Final bill verified after inspection. (sample data)', 'created_at' => $now, 'updated_at' => $now]);
        DB::table('payments')->insert(['activity_id' => $a1, 'final_bill_id' => $fb1, 'gp_id' => $gp($g), 'financial_year_id' => $fy26, 'amount' => 825000, 'payment_date' => '2026-11-20', 'reference_number' => 'PAY/2026-27/SR/0001', 'status' => 'Processed', 'processed_by' => $users['block_tam'], 'remarks' => 'Sample payment processed through e-transfer.', 'created_at' => $now, 'updated_at' => $now]);
        DB::table('financial_transactions')->insert(['gp_id' => $gp($g), 'financial_year_id' => $fy26, 'fund_id' => $funds['FC15'], 'activity_id' => $a1, 'type' => 'Expenditure', 'amount' => 825000, 'transaction_date' => '2026-11-20', 'reference_number' => 'PAY/2026-27/SR/0001', 'remarks' => 'Payment against final bill FB/SR/26-27/001', 'created_by' => $users['block_tam'], 'created_at' => $now]);

        $a2 = $createActivity(['gp' => $g, 'fund' => 'SFC', 'sansad' => 2, 'name' => 'Upgradation of village drainage channel at Sansad II', 'category' => 'Drainage', 'amount' => 320000, 'status' => 'Inspection Completed', 'lat' => $gl - 0.0006, 'lng' => $gn + 0.0007, 'location' => 'Madhya Para, Sansad II']);
        $seedProgress($a2, $g, $users['gp_sri'], [['Before', 40, true], ['Ongoing', 20, true], ['Completed', 5, true]]);
        $seedInspection($a2, $g, 'Sub-Division', ['insp_sd_tam'], 'Approved');

        $a3 = $createActivity(['gp' => $g, 'fund' => 'MGNREGA', 'sansad' => 3, 'name' => 'Installation of solar street lights near primary school', 'category' => 'Street Lighting', 'amount' => 180000, 'status' => 'Work Completed', 'lat' => $gl + 0.0009, 'lng' => $gn - 0.0005, 'location' => 'Primary School Lane, Sansad III']);
        $seedProgress($a3, $g, $users['gp_sri'], [['Before', 35, true], ['Ongoing', 18, true], ['Completed', 3, false]]);

        $a4 = $createActivity(['gp' => $g, 'fund' => 'SFC', 'sansad' => 3, 'name' => 'Repair of culvert at Sansad III', 'category' => 'Roads & Bridges', 'amount' => 260000, 'status' => 'Work Ongoing', 'lat' => $gl + 0.0012, 'lng' => $gn + 0.0002, 'location' => 'Culvert near Dakshin Para, Sansad III']);
        $seedProgress($a4, $g, $users['gp_sri'], [['Before', 30, true], ['Ongoing', 12, true]]);

        $a5 = $createActivity(['gp' => $g, 'fund' => 'FC15', 'sansad' => 2, 'name' => 'Construction of community toilet near GP office', 'category' => 'Sanitation', 'amount' => 420000, 'status' => 'Work Ongoing', 'lat' => $gl - 0.0002, 'lng' => $gn - 0.0009, 'location' => 'Near Gram Panchayat Office, Sansad II']);
        $seedProgress($a5, $g, $users['gp_sri'], [['Before', 22, true]]);

        $a6 = $createActivity(['gp' => $g, 'fund' => 'MGNREGA', 'sansad' => 4, 'name' => 'Development of pond-side bathing ghat', 'category' => 'Community Infrastructure', 'amount' => 150000, 'status' => 'Work Ongoing', 'lat' => $gl + 0.0001, 'lng' => $gn + 0.0012, 'location' => 'Pond side, Sansad IV']);

        $a7 = $createActivity(['gp' => $g, 'fund' => 'MGNREGA', 'sansad' => 4, 'name' => 'Renovation of anganwadi centre', 'category' => 'Education', 'amount' => 240000, 'status' => 'Final Bill Submitted', 'lat' => $gl + 0.0003, 'lng' => $gn - 0.0011, 'location' => 'Anganwadi Centre, Sansad IV', 'wo_date' => '2026-06-28']);
        $seedProgress($a7, $g, $users['gp_sri'], [['Before', 50, true], ['Ongoing', 30, true], ['Completed', 15, true]]);
        $seedInspection($a7, $g, 'Sub-Division', ['insp_sd_tam'], 'Approved');
        DB::table('final_bills')->insert(['activity_id' => $a7, 'gp_id' => $gp($g), 'financial_year_id' => $fy26, 'bill_number' => 'FB/SR/26-27/002', 'amount' => 232000, 'document_id' => $doc('fb-sr-2', 'Final Bill FB/SR/26-27/002 – Anganwadi renovation, Srirampur', 'final-bills'), 'status' => 'Submitted', 'submitted_by' => $users['gp_sri'], 'submitted_at' => '2026-12-10 11:30:00', 'remarks' => 'Final bill submitted for payment. (sample data)', 'created_at' => $now, 'updated_at' => $now]);

        $a8 = $createActivity(['gp' => $g, 'fund' => 'FC15', 'sansad' => 1, 'name' => 'Construction of paver-block path at Harijan Para', 'category' => 'Roads & Bridges', 'amount' => 280000, 'status' => 'Plan Approved', 'lat' => $gl + 0.0007, 'lng' => $gn - 0.0001, 'location' => 'Harijan Para, Sansad I']);
        $a9 = $createActivity(['gp' => $g, 'fund' => 'SFC', 'sansad' => 4, 'name' => 'Sinking of tubewell near Sansad IV', 'category' => 'Drinking Water', 'amount' => 210000, 'status' => 'Plan Approved', 'lat' => $gl + 0.001, 'lng' => $gn + 0.0007, 'location' => 'Near community hall, Sansad IV']);
        $a10 = $createActivity(['gp' => $g, 'fund' => 'FC15', 'sansad' => 2, 'name' => 'Beautification of GP office premises', 'category' => 'Community Infrastructure', 'amount' => 120000, 'status' => 'Plan Pending', 'lat' => $gl - 0.0003, 'lng' => $gn - 0.0006, 'location' => 'Gram Panchayat Office, Sansad II']);
        $a11 = $createActivity(['gp' => $g, 'fund' => 'FC15', 'sansad' => 2, 'name' => 'Installation of RO water plant at Sansad II', 'category' => 'Drinking Water', 'amount' => 450000, 'status' => 'Plan Pending', 'lat' => $gl - 0.0007, 'lng' => $gn - 0.0002, 'location' => 'Madhya Para, Sansad II']);
        $a12 = $createActivity(['gp' => $g, 'fund' => 'SFC', 'sansad' => 4, 'name' => 'Construction of brick drain at Sansad IV', 'category' => 'Drainage', 'amount' => 500000, 'status' => 'Draft', 'lat' => $gl + 0.0004, 'lng' => $gn - 0.0008, 'location' => 'Dakshin Para, Sansad IV']);
        $a13 = $createActivity(['gp' => $g, 'fund' => 'MGNREGA', 'sansad' => 3, 'name' => 'Repair of primary school boundary wall', 'category' => 'Education', 'amount' => 200000, 'status' => 'Abandoned', 'lat' => $gl + 0.0008, 'lng' => $gn - 0.0003, 'location' => 'Primary School, Sansad III']);
        DB::table('abandoned_activities')->insert(['activity_id' => $a13, 'gp_id' => $gp($g), 'reason' => 'Site not handed over by the school management before the monsoon; work shifted to the next plan.', 'abandoned_by' => $users['gp_sri'], 'abandoned_at' => '2026-08-12 11:00:00', 'is_used_in_supplementary' => 0, 'created_at' => $now, 'updated_at' => $now]);
        $a14 = $createActivity(['gp' => $g, 'fund' => 'FC15', 'sansad' => 4, 'name' => 'Construction of waiting shed at Srirampur bus stop', 'category' => 'Community Infrastructure', 'amount' => 330000, 'status' => 'Technical Approved', 'lat' => $gl + 0.0002, 'lng' => $gn + 0.0009, 'location' => 'Srirampur Bus Stop, Sansad IV']);

        /* ----- Nandakumar GP (PUR-TAM-1-02) ----- */
        $g = 'PUR-TAM-1-02'; [$gl, $gn] = $gpCoords[$g];
        $b1 = $createActivity(['gp' => $g, 'fund' => 'FC15', 'sansad' => 1, 'name' => 'Construction of CC road from Nandakumar More to School', 'category' => 'Roads & Bridges', 'amount' => 620000, 'status' => 'Work Completed', 'lat' => $gl + 0.0004, 'lng' => $gn + 0.0002, 'location' => 'Nandakumar More to High School, Sansad I']);
        $seedProgress($b1, $g, $users['gp_nan'], [['Before', 42, true], ['Ongoing', 24, true], ['Completed', 4, false]]);
        $createActivity(['gp' => $g, 'fund' => 'SFC', 'sansad' => 2, 'name' => 'Renovation of GP office building', 'category' => 'Community Infrastructure', 'amount' => 350000, 'status' => 'Plan Approved', 'lat' => $gl - 0.0002, 'lng' => $gn - 0.0003, 'location' => 'Nandakumar Gram Panchayat Office, Sansad II']);
        $createActivity(['gp' => $g, 'fund' => 'MGNREGA', 'sansad' => 3, 'name' => 'Cleaning and deepening of village pond', 'category' => 'Community Infrastructure', 'amount' => 160000, 'status' => 'Plan Pending', 'lat' => $gl - 0.0006, 'lng' => $gn + 0.0005, 'location' => 'Village pond, Sansad III']);

        /* ----- Basudevpur GP (PUR-TAM-2-01) ----- */
        $g = 'PUR-TAM-2-01'; [$gl, $gn] = $gpCoords[$g];
        $c1 = $createActivity(['gp' => $g, 'fund' => 'SFC', 'sansad' => 1, 'name' => 'Construction of drain from Tantigeria to Main Road', 'category' => 'Drainage', 'amount' => 340000, 'status' => 'Work Ongoing', 'lat' => $gl + 0.0005, 'lng' => $gn + 0.0004, 'location' => 'Tantigeria to Main Road, Sansad I']);
        $seedProgress($c1, $g, $users['gp_bas'], [['Before', 16, false, false]]);
        $createActivity(['gp' => $g, 'fund' => 'FC15', 'sansad' => 2, 'name' => 'Installation of tube well at Sansad II', 'category' => 'Drinking Water', 'amount' => 275000, 'status' => 'Plan Approved', 'lat' => $gl - 0.0004, 'lng' => $gn + 0.0003, 'location' => 'Sansad II, near temple', 'approver' => $users['block_mat']]);
        $createActivity(['gp' => $g, 'fund' => 'MGNREGA', 'sansad' => 3, 'name' => 'Painting and repair of ICDS centre', 'category' => 'Education', 'amount' => 180000, 'status' => 'Plan Pending', 'lat' => $gl - 0.0006, 'lng' => $gn - 0.0002, 'location' => 'ICDS Centre, Sansad III']);

        /* ----- Kola GP (PUR-TAM-2-02) ----- */
        $g = 'PUR-TAM-2-02'; [$gl, $gn] = $gpCoords[$g];
        $d1 = $createActivity(['gp' => $g, 'fund' => 'PMGSY', 'sansad' => 1, 'name' => 'Construction of concrete road at Kola Paschim Para', 'category' => 'Roads & Bridges', 'amount' => 900000, 'status' => 'Work Ongoing', 'lat' => $gl + 0.0006, 'lng' => $gn + 0.0003, 'location' => 'Kola Paschim Para, Sansad I', 'approver' => $users['block_mat']]);
        $seedProgress($d1, $g, $users['gp_kola'], [['Before', 28, true], ['Ongoing', 9, true]]);
        $createActivity(['gp' => $g, 'fund' => 'SFC', 'sansad' => 2, 'name' => 'Repair of school toilet', 'category' => 'Sanitation', 'amount' => 220000, 'status' => 'Plan Approved', 'lat' => $gl - 0.0003, 'lng' => $gn + 0.0005, 'location' => 'Kola High School, Sansad II', 'approver' => $users['block_mat']]);
        $createActivity(['gp' => $g, 'fund' => 'MGNREGA', 'sansad' => 3, 'name' => 'Plantation and beautification near GP office', 'category' => 'Social Welfare', 'amount' => 120000, 'status' => 'Plan Pending', 'lat' => $gl - 0.0005, 'lng' => $gn - 0.0004, 'location' => 'GP office campus, Sansad III']);

        /* ----- Gourhati GP (HUG-ARA-1-01) ----- */
        $g = 'HUG-ARA-1-01'; [$gl, $gn] = $gpCoords[$g];
        $e1 = $createActivity(['gp' => $g, 'fund' => 'PMGSY', 'sansad' => 1, 'name' => 'Construction of concrete road from Gourhati Market to Station Road', 'category' => 'Roads & Bridges', 'amount' => 1200000, 'status' => 'Inspection Pending', 'lat' => $gl + 0.0005, 'lng' => $gn + 0.0004, 'location' => 'Gourhati Market to Station Road, Sansad I', 'approver' => $users['block_ara'], 'approval_date' => '2026-05-22']);
        $seedProgress($e1, $g, $users['gp_gour'], [['Before', 44, true], ['Ongoing', 26, true], ['Completed', 7, true]]);
        $seedInspection($e1, $g, 'Joint Block and Sub-Division', [], 'Pending Assignment');
        $createActivity(['gp' => $g, 'fund' => 'SFC', 'sansad' => 2, 'name' => 'Upgradation of health sub-centre drainage', 'category' => 'Health', 'amount' => 300000, 'status' => 'Plan Approved', 'lat' => $gl - 0.0004, 'lng' => $gn + 0.0002, 'location' => 'Health Sub-Centre, Sansad II', 'approver' => $users['block_ara']]);
        $createActivity(['gp' => $g, 'fund' => 'FC15', 'sansad' => 3, 'name' => 'Installation of water ATM at bus stand', 'category' => 'Drinking Water', 'amount' => 230000, 'status' => 'Plan Pending', 'lat' => $gl - 0.0006, 'lng' => $gn - 0.0003, 'location' => 'Gourhati Bus Stand, Sansad III']);

        /* ----- Tirol GP (HUG-ARA-1-02) ----- */
        $g = 'HUG-ARA-1-02'; [$gl, $gn] = $gpCoords[$g];
        $createActivity(['gp' => $g, 'fund' => 'SFC', 'sansad' => 1, 'name' => 'Construction of culvert at Tirol-East', 'category' => 'Roads & Bridges', 'amount' => 330000, 'status' => 'Technical Approved', 'lat' => $gl + 0.0005, 'lng' => $gn + 0.0003, 'location' => 'Tirol-East, Sansad I', 'approver' => $users['block_ara']]);
        $createActivity(['gp' => $g, 'fund' => 'MGNREGA', 'sansad' => 2, 'name' => 'Repair of village road after monsoon', 'category' => 'Roads & Bridges', 'amount' => 250000, 'status' => 'Plan Approved', 'lat' => $gl - 0.0003, 'lng' => $gn + 0.0005, 'location' => 'Tirol Main Road, Sansad II', 'approver' => $users['block_ara']]);
        $createActivity(['gp' => $g, 'fund' => 'FC15', 'sansad' => 3, 'name' => 'Solar street light phase-II', 'category' => 'Street Lighting', 'amount' => 400000, 'status' => 'Plan Approved', 'lat' => $gl - 0.0006, 'lng' => $gn - 0.0003, 'location' => 'Tirol Dakshin Para, Sansad III', 'approver' => $users['block_ara']]);
        $createActivity(['gp' => $g, 'fund' => 'SFC', 'sansad' => 2, 'name' => 'Renovation of community hall', 'category' => 'Community Infrastructure', 'amount' => 550000, 'status' => 'Plan Pending', 'lat' => $gl - 0.0002, 'lng' => $gn - 0.0005, 'location' => 'Community Hall, Sansad II']);

        /* ---------- Supplementary plans ---------- */
        $suppDoc = fn (string $key, string $title) => $doc($key, $title, 'supplementary');
        // Plan A – fully approved GP plan for Srirampur.
        $planA = DB::table('supplementary_plans')->insertGetId([
            'plan_number' => 'SP-PUR-TAM-1-01-2627-001', 'gp_id' => $gp('PUR-TAM-1-01'), 'financial_year_id' => $fy26, 'title' => 'Supplementary Plan 2026-27 – Footbridge and school boundary wall', 'origin_level' => 'GP',
            'status' => 'Approved by District', 'current_level' => 'Completed', 'template_document_id' => $suppDoc('sp-a-template', 'Completed Supplementary Plan Template – SP-PUR-TAM-1-01-2627-001'), 'resolution_document_id' => $suppDoc('sp-a-resolution', 'Gram Panchayat Resolution – SP-PUR-TAM-1-01-2627-001'), 'recommendation_document_id' => $suppDoc('sp-a-rec', 'BDO Recommendation Letter – SP-PUR-TAM-1-01-2627-001'), 'signed_recommendation_document_id' => $suppDoc('sp-a-rec-signed', 'Signed Block Recommendation – SP-PUR-TAM-1-01-2627-001'), 'final_approval_document_id' => $suppDoc('sp-a-final', 'District Final Approval – SP-PUR-TAM-1-01-2627-001'),
            'approval_date' => '2026-09-25', 'approval_remarks' => 'Approved by the District authority with the direction to complete the works in the current financial year. (sample data)', 'submitted_by' => $users['gp_sri'], 'submitted_at' => '2026-08-20 12:00:00', 'created_at' => $now, 'updated_at' => $now,
        ]);
        $a16 = $createActivity(['gp' => 'PUR-TAM-1-01', 'fund' => 'SFC', 'sansad' => 3, 'name' => 'Construction of footbridge over canal at Sansad III', 'category' => 'Roads & Bridges', 'amount' => 380000, 'status' => 'Plan Approved', 'plan_type' => 'Supplementary', 'approval_type' => 'Supplementary', 'approval_date' => '2026-09-25', 'supplementary_plan_id' => $planA, 'approval_doc' => $suppDoc('sp-a-final', 'District Final Approval – SP-PUR-TAM-1-01-2627-001'), 'lat' => 22.3020, 'lng' => 87.9220, 'location' => 'Canal crossing, Sansad III']);
        DB::table('supplementary_items')->insert(['plan_id' => $planA, 'activity_id' => $a13, 'item_type' => 'Abandoned', 'name' => null, 'fund_id' => null, 'sansad_id' => null, 'amount' => 200000, 'remarks' => 'Abandoned activity from the approved annual plan.', 'created_at' => $now, 'updated_at' => $now]);
        DB::table('supplementary_items')->insert(['plan_id' => $planA, 'activity_id' => $a16, 'item_type' => 'New', 'name' => 'Construction of footbridge over canal at Sansad III', 'fund_id' => $funds['SFC'], 'sansad_id' => $sansads['PUR-TAM-1-01'][3], 'amount' => 380000, 'remarks' => null, 'created_at' => $now, 'updated_at' => $now]);
        DB::table('abandoned_activities')->where('activity_id', $a13)->update(['is_used_in_supplementary' => 1]);
        foreach ([['GP', 'Submitted by GP', 'Submitted with resolution and template', 'sp-a-template', '2026-08-20'], ['Sub-Division', 'Verified & forwarded', 'Verified and forwarded to Block for BDO recommendation', null, '2026-08-28'], ['Block', 'Recommended by BDO/Block', 'Recommended for District approval', 'sp-a-rec-signed', '2026-09-05'], ['District', 'Final approval', 'Approved in the District supplementary plan meeting', 'sp-a-final', '2026-09-25']] as [$lvl, $act, $rem, $dkey, $date]) {
            DB::table('supplementary_approvals')->insert(['plan_id' => $planA, 'level' => $lvl, 'action' => $act, 'remarks' => $rem, 'document_id' => $dkey ? DB::table('documents')->where('title', 'like', '%' . ($dkey === 'sp-a-template' ? 'Completed Supplementary Plan Template – SP-PUR-TAM-1-01-2627-001' : ($dkey === 'sp-a-rec-signed' ? 'Signed Block Recommendation – SP-PUR-TAM-1-01-2627-001' : 'District Final Approval – SP-PUR-TAM-1-01-2627-001')) . '%')->value('id') : null, 'acted_by' => $users[$lvl === 'GP' ? 'gp_sri' : ($lvl === 'Sub-Division' ? 'sd_tam' : ($lvl === 'Block' ? 'block_tam' : 'dist_pur'))], 'acted_at' => $date . ' 15:00:00']);
        }

        // Plan C – Srirampur GP, awaiting District approval.
        $planC = DB::table('supplementary_plans')->insertGetId([
            'plan_number' => 'SP-PUR-TAM-1-01-2627-002', 'gp_id' => $gp('PUR-TAM-1-01'), 'financial_year_id' => $fy26, 'title' => 'Supplementary Plan 2026-27 – High-mast light at Sansad I', 'origin_level' => 'GP',
            'status' => 'Recommended by Block', 'current_level' => 'District', 'template_document_id' => $suppDoc('sp-c-template', 'Completed Supplementary Plan Template – SP-PUR-TAM-1-01-2627-002'), 'resolution_document_id' => $suppDoc('sp-c-resolution', 'Gram Panchayat Resolution – SP-PUR-TAM-1-01-2627-002'), 'recommendation_document_id' => $suppDoc('sp-c-rec', 'BDO Recommendation Letter – SP-PUR-TAM-1-01-2627-002'), 'signed_recommendation_document_id' => $suppDoc('sp-c-rec-signed', 'Signed Block Recommendation – SP-PUR-TAM-1-01-2627-002'),
            'submitted_by' => $users['gp_sri'], 'submitted_at' => '2026-11-20 11:00:00', 'created_at' => $now, 'updated_at' => $now,
        ]);
        $a15 = $createActivity(['gp' => 'PUR-TAM-1-01', 'fund' => 'FC15', 'sansad' => 1, 'name' => 'Installation of high-mast light at Sansad I', 'category' => 'Street Lighting', 'amount' => 240000, 'status' => 'Draft', 'plan_type' => 'Supplementary', 'supplementary_plan_id' => $planC, 'lat' => 22.3025, 'lng' => 87.9225, 'location' => 'Bus stand crossing, Sansad I']);
        DB::table('supplementary_items')->insert(['plan_id' => $planC, 'activity_id' => $a15, 'item_type' => 'New', 'name' => 'Installation of high-mast light at Sansad I', 'fund_id' => $funds['FC15'], 'sansad_id' => $sansads['PUR-TAM-1-01'][1], 'amount' => 240000, 'created_at' => $now, 'updated_at' => $now]);
        foreach ([['GP', 'Submitted by GP', 'Submitted with resolution and template', 'sp-c-template', '2026-11-20', 'gp_sri'], ['Sub-Division', 'Verified & forwarded', 'Verified and forwarded to Block', null, '2026-11-24', 'sd_tam'], ['Block', 'Recommended by BDO/Block', 'Recommended for District approval', 'sp-c-rec-signed', '2026-11-28', 'block_tam']] as [$lvl, $act, $rem, $dkey, $date, $uk]) {
            DB::table('supplementary_approvals')->insert(['plan_id' => $planC, 'level' => $lvl, 'action' => $act, 'remarks' => $rem, 'document_id' => $dkey === 'sp-c-template' ? $docCache['sp-c-template'] : ($dkey === 'sp-c-rec-signed' ? $docCache['sp-c-rec-signed'] : null), 'acted_by' => $users[$uk], 'acted_at' => $date . ' 12:00:00']);
        }

        // Plan D – Block-originated plan for Nandakumar, bypasses Sub-Division verification.
        $planD = DB::table('supplementary_plans')->insertGetId([
            'plan_number' => 'SP-PUR-TAM-1-02-2627-001', 'gp_id' => $gp('PUR-TAM-1-02'), 'financial_year_id' => $fy26, 'title' => 'Block-originated Supplementary Plan – Embankment repair near canal', 'origin_level' => 'Block',
            'status' => 'Recommended by Block', 'current_level' => 'District', 'recommendation_document_id' => $suppDoc('sp-d-rec', 'BDO Recommendation Letter – SP-PUR-TAM-1-02-2627-001 (Block-originated)'), 'signed_recommendation_document_id' => $suppDoc('sp-d-rec-signed', 'Signed Block Recommendation – SP-PUR-TAM-1-02-2627-001 (Block-originated)'),
            'submitted_by' => $users['block_tam'], 'submitted_at' => '2026-12-01 10:30:00', 'created_at' => $now, 'updated_at' => $now,
        ]);
        $b4 = $createActivity(['gp' => 'PUR-TAM-1-02', 'fund' => 'MGNREGA', 'sansad' => 2, 'name' => 'Repair of embankment along canal near Nandakumar', 'category' => 'Irrigation', 'amount' => 500000, 'status' => 'Draft', 'plan_type' => 'Supplementary', 'supplementary_plan_id' => $planD, 'lat' => 22.3200, 'lng' => 87.8960, 'location' => 'Canal embankment, Sansad II']);
        DB::table('supplementary_items')->insert(['plan_id' => $planD, 'activity_id' => $b4, 'item_type' => 'New', 'name' => 'Repair of embankment along canal near Nandakumar', 'fund_id' => $funds['MGNREGA'], 'sansad_id' => $sansads['PUR-TAM-1-02'][2], 'amount' => 500000, 'created_at' => $now, 'updated_at' => $now]);
        DB::table('supplementary_approvals')->insert(['plan_id' => $planD, 'level' => 'Block', 'action' => 'Submitted by Block (Sub-Division verification bypassed)', 'remarks' => 'Block-originated plan forwarded directly to the District; Sub-Division verification is not applicable.', 'document_id' => $docCache['sp-d-rec-signed'], 'acted_by' => $users['block_tam'], 'acted_at' => '2026-12-01 10:30:00']);
        DB::table('supplementary_approvals')->insert(['plan_id' => $planD, 'level' => 'Block', 'action' => 'Recommended by BDO/Block', 'remarks' => 'Recommended to the District for final approval.', 'document_id' => $docCache['sp-d-rec-signed'], 'acted_by' => $users['block_tam'], 'acted_at' => '2026-12-01 11:00:00']);

        /* ---------- Settings, report register, notifications ---------- */
        DB::table('system_settings')->insert(['key' => 'inspection_thresholds', 'value' => json_encode(config('gp.default_inspection')), 'group' => 'inspection', 'updated_by' => $users['state'], 'created_at' => $now, 'updated_at' => $now]);
        foreach ([
            ['PUR-TAM-1-01', $fy26, 'action_plan', 'GP Action Plan', 'WBP20261224DEMO01', '2026-12-01 10:00:00'],
            ['PUR-TAM-1-01', $fy26, 'financial_statement', 'Financial Statement', 'WBP20261224DEMO02', '2026-12-02 11:00:00'],
            ['HUG-ARA-1-01', $fy26, 'work_order', 'Work Order Report', 'WBP20261224DEMO03', '2026-12-03 12:00:00'],
            ['PUR-TAM-1-01', $fy26, 'activity_progress', 'Activity Progress Report', 'WBP20261224DEMO04', '2026-12-04 13:00:00'],
        ] as [$gc, $fyid, $type, $title, $vid, $at]) DB::table('report_publications')->insert(['gp_id' => $gps[$gc], 'financial_year_id' => $fyid, 'report_type' => $type, 'title' => $title, 'verification_id' => $vid, 'is_published' => 1, 'published_by' => $users['gp_sri'], 'published_at' => $at, 'created_at' => $now, 'updated_at' => $now]);

        foreach (['gp_sri' => '3 activities are awaiting annual plan approval. Review the Plan Pending list.', 'block_tam' => '2 supplementary plans are recommended and await District approval. Technical approvals are pending for Srirampur GP.', 'dist_pur' => '2 supplementary plans are waiting for final approval in Purba Medinipur district.', 'insp_blk_tam' => 'You have new inspection work. Open the Inspections module to view assigned requests.', 'insp_sd_tam' => 'You have new inspection work. Open the Inspections module to view assigned requests.'] as $uk => $msg) {
            DB::table('notifications')->insert(['user_id' => $users[$uk], 'title' => 'GP-SMMS update', 'message' => $msg, 'type' => 'info', 'link' => null, 'is_read' => 0, 'created_at' => $now->copy()->subHours(2)]);
        }
        DB::table('audit_logs')->insert(['user_id' => $users['super'], 'action' => 'demo.seed', 'module' => 'system', 'description' => 'Seeded development/test data for GP-SMMS. All records are sample data, not government records.', 'ip_address' => '127.0.0.1', 'created_at' => $now]);
    }
}
