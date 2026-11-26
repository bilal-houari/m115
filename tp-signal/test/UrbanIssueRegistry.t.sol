// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {UrbanIssueRegistry} from "../contracts/UrbanIssueRegistry.sol";

interface Vm {
    function prank(address) external;
    function expectRevert() external;
    function expectRevert(bytes calldata) external;
}

contract UrbanIssueRegistryTest {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    UrbanIssueRegistry private registry;

    address private constant CITIZEN = address(0xC17);
    address private constant TEAM = address(0x7EA);
    address private constant OTHER = address(0xBAD);

    function setUp() public {
        registry = new UrbanIssueRegistry();
    }

    function testCreateAndReadIssue() public {
        vm.prank(CITIZEN);
        uint256 id = registry.createIssue(
            "CITY-2026-001",
            UrbanIssueRegistry.IssueType.StreetLight,
            "Avenue Mohammed V",
            "Streetlight not working",
            "2026-11-19",
            UrbanIssueRegistry.Priority.High,
            "Citizen01"
        );

        require(id == 1, "unexpected issue ID");
        require(registry.issueCount() == 1, "issue was not counted");

        UrbanIssueRegistry.Issue memory issue = registry.getIssueById(id);
        require(issue.id == 1, "wrong internal ID");
        require(keccak256(bytes(issue.issueId)) == keccak256("CITY-2026-001"), "wrong issue code");
        require(issue.issueType == UrbanIssueRegistry.IssueType.StreetLight, "wrong type");
        require(issue.priority == UrbanIssueRegistry.Priority.High, "wrong priority");
        require(issue.status == UrbanIssueRegistry.Status.Reported, "wrong status");
        require(issue.reporter == CITIZEN, "wrong reporter address");

        UrbanIssueRegistry.Issue memory byCode = registry.getIssueByCode("CITY-2026-001");
        require(byCode.id == id, "code lookup failed");
        require(registry.getHistory(id).length == 1, "creation history missing");
    }

    function testIssueCodeCannotBeReused() public {
        _createDefault("CITY-2026-001");
        vm.expectRevert(bytes("issue ID already used"));
        _createDefault("CITY-2026-001");
    }

    function testRequiredFieldsAreChecked() public {
        vm.expectRevert(bytes("issue ID required"));
        _create("", "Avenue Mohammed V", "Streetlight not working");

        vm.expectRevert(bytes("location required"));
        _create("CITY-2026-002", "", "Streetlight not working");

        vm.expectRevert(bytes("description required"));
        _create("CITY-2026-003", "Avenue Mohammed V", "");
    }

    function testOnlyOwnerCanManageAnIssue() public {
        _createDefault("CITY-2026-001");

        vm.expectRevert(bytes("not owner"));
        vm.prank(OTHER);
        registry.assignTeam(1, "UrbanTeam01");

        vm.expectRevert(bytes("not owner"));
        vm.prank(OTHER);
        registry.updateStatus(1, UrbanIssueRegistry.Status.InProgress, "");
    }

    function testAssignAndFollowStatusLifecycle() public {
        _createDefault("CITY-2026-001");

        registry.assignTeam(1, "UrbanTeam01");
        UrbanIssueRegistry.Issue memory issue = registry.getIssueById(1);
        require(issue.status == UrbanIssueRegistry.Status.Assigned, "issue was not assigned");
        require(keccak256(bytes(issue.assignedTo)) == keccak256("UrbanTeam01"), "wrong team");

        registry.updateStatus(1, UrbanIssueRegistry.Status.InProgress, "Technician dispatched");
        registry.updateStatus(1, UrbanIssueRegistry.Status.Resolved, "Lamp replaced");
        registry.updateStatus(1, UrbanIssueRegistry.Status.Closed, "Citizen confirmed");

        issue = registry.getIssueById(1);
        require(issue.status == UrbanIssueRegistry.Status.Closed, "issue was not closed");
        require(registry.getHistory(1).length == 5, "history is incomplete");

        vm.expectRevert(bytes("issue closed"));
        registry.addComment(1, "Late comment");
    }

    function testStatusCannotGoBackwards() public {
        _createDefault("CITY-2026-001");
        registry.assignTeam(1, "UrbanTeam01");
        registry.updateStatus(1, UrbanIssueRegistry.Status.Resolved, "Fixed");

        vm.expectRevert(bytes("status cannot go back"));
        registry.updateStatus(1, UrbanIssueRegistry.Status.InProgress, "Reopened");
    }

    function testAssignedStatusRequiresTeam() public {
        _createDefault("CITY-2026-001");

        vm.expectRevert(bytes("assigned status requires a team"));
        registry.updateStatus(1, UrbanIssueRegistry.Status.Assigned, "");
    }

    function testBatchImport() public {
        UrbanIssueRegistry.IssueInput[] memory inputs = new UrbanIssueRegistry.IssueInput[](2);
        inputs[0] = UrbanIssueRegistry.IssueInput(
            "CITY-2026-010",
            UrbanIssueRegistry.IssueType.Waste,
            "Marche Central",
            "Bins overflowing",
            "2026-11-20",
            UrbanIssueRegistry.Priority.Medium,
            "Citizen05",
            "SanitationTeam",
            UrbanIssueRegistry.Status.Assigned
        );
        inputs[1] = UrbanIssueRegistry.IssueInput(
            "CITY-2026-011",
            UrbanIssueRegistry.IssueType.Road,
            "Avenue Hassan II",
            "Cracked pavement",
            "2026-11-19",
            UrbanIssueRegistry.Priority.Low,
            "Citizen06",
            "",
            UrbanIssueRegistry.Status.Reported
        );

        registry.createIssues(inputs);
        require(registry.issueCount() == 2, "batch was not imported");
        require(
            registry.getIssueById(1).status == UrbanIssueRegistry.Status.Assigned,
            "preset status was not stored"
        );
    }

    function testCitizenCannotPresetStatusOnImport() public {
        UrbanIssueRegistry.IssueInput[] memory inputs = new UrbanIssueRegistry.IssueInput[](1);
        inputs[0] = UrbanIssueRegistry.IssueInput(
            "CITY-2026-020",
            UrbanIssueRegistry.IssueType.Water,
            "Rue de la Liberte",
            "Broken pipe",
            "2026-11-20",
            UrbanIssueRegistry.Priority.High,
            "Citizen07",
            "WaterTeam",
            UrbanIssueRegistry.Status.InProgress
        );

        vm.expectRevert(bytes("only owner can preset status"));
        vm.prank(OTHER);
        registry.createIssues(inputs);
    }

    function testOwnershipCanBeTransferred() public {
        registry.transferOwnership(TEAM);
        require(registry.owner() == TEAM, "owner was not changed");
    }

    function _createDefault(string memory code) private {
        _create(code, "Avenue Mohammed V", "Streetlight not working");
    }

    function _create(string memory code, string memory location, string memory description) private {
        registry.createIssue(
            code,
            UrbanIssueRegistry.IssueType.StreetLight,
            location,
            description,
            "2026-11-19",
            UrbanIssueRegistry.Priority.High,
            "Citizen01"
        );
    }
}
