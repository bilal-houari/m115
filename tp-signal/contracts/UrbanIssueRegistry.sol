// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract UrbanIssueRegistry {
    enum IssueType {
        StreetLight,
        Road,
        Water,
        Waste,
        Other
    }

    enum Priority {
        Low,
        Medium,
        High
    }

    enum Status {
        Reported,
        Assigned,
        InProgress,
        Resolved,
        Closed
    }

    struct Issue {
        uint256 id;
        string issueId;
        IssueType issueType;
        string location;
        string description;
        string reportDate;
        Priority priority;
        string reportedBy;
        address reporter;
        string assignedTo;
        Status status;
        uint256 createdAt;
        uint256 updatedAt;
    }

    struct HistoryEntry {
        uint256 timestamp;
        address actor;
        Status status;
        string assignedTo;
        string comment;
    }

    struct IssueInput {
        string issueId;
        IssueType issueType;
        string location;
        string description;
        string reportDate;
        Priority priority;
        string reportedBy;
        string assignedTo;
        Status status;
    }

    address public owner;
    uint256 public issueCount;
    mapping(uint256 => Issue) private issues;
    mapping(uint256 => HistoryEntry[]) private histories;
    mapping(string => uint256) private issueByCode;

    event IssueCreated(uint256 indexed id, string issueId, address indexed reporter);
    event TeamAssigned(uint256 indexed id, string team, address indexed actor);
    event StatusUpdated(uint256 indexed id, Status status, string comment, address indexed actor);
    event CommentAdded(uint256 indexed id, string comment, address indexed actor);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    function createIssue(
        string calldata issueId,
        IssueType issueType,
        string calldata location,
        string calldata description,
        string calldata reportDate,
        Priority priority,
        string calldata reportedBy
    ) external returns (uint256 id) {
        return _createIssue(issueId, issueType, location, description, reportDate, priority, reportedBy, "", Status.Reported);
    }

    function createIssues(IssueInput[] calldata inputs) external {
        require(inputs.length > 0, "empty batch");
        for (uint256 i; i < inputs.length; ++i) {
            IssueInput calldata input = inputs[i];
            _createIssue(
                input.issueId,
                input.issueType,
                input.location,
                input.description,
                input.reportDate,
                input.priority,
                input.reportedBy,
                input.assignedTo,
                input.status
            );
        }
    }

    function assignTeam(uint256 id, string calldata team) external onlyOwner {
        Status nextStatus = issues[id].status == Status.Reported ? Status.Assigned : issues[id].status;
        _updateIssue(id, team, nextStatus, "");
    }

    function updateStatus(uint256 id, Status status, string calldata comment) external onlyOwner {
        _updateIssue(id, issues[id].assignedTo, status, comment);
    }

    function updateIssue(uint256 id, string calldata team, Status status, string calldata comment) external onlyOwner {
        _updateIssue(id, team, status, comment);
    }

    function addComment(uint256 id, string calldata comment) external onlyOwner {
        _updateIssue(id, issues[id].assignedTo, issues[id].status, comment);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "invalid owner");
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    function getIssueById(uint256 id) public view returns (Issue memory) {
        require(id > 0 && id <= issueCount, "unknown issue");
        return issues[id];
    }

    function getIssueByCode(string calldata issueId) external view returns (Issue memory) {
        uint256 id = issueByCode[issueId];
        require(id != 0, "unknown issue");
        return issues[id];
    }

    function getIssues() external view returns (Issue[] memory all) {
        all = new Issue[](issueCount);
        for (uint256 i = 1; i <= issueCount; ++i) {
            all[i - 1] = issues[i];
        }
    }

    function getHistory(uint256 id) external view returns (HistoryEntry[] memory) {
        require(id > 0 && id <= issueCount, "unknown issue");
        return histories[id];
    }

    function _createIssue(
        string memory issueId,
        IssueType issueType,
        string memory location,
        string memory description,
        string memory reportDate,
        Priority priority,
        string memory reportedBy,
        string memory assignedTo,
        Status initialStatus
    ) private returns (uint256 id) {
        // Batch import validates each item, so these checks necessarily run in a loop.
        // forge-lint: disable-next-line(require-revert-in-loop)
        require(bytes(issueId).length > 0, "issue ID required");
        // forge-lint: disable-next-line(require-revert-in-loop)
        require(issueByCode[issueId] == 0, "issue ID already used");
        // forge-lint: disable-next-line(require-revert-in-loop)
        require(bytes(location).length > 0, "location required");
        // forge-lint: disable-next-line(require-revert-in-loop)
        require(bytes(description).length > 0, "description required");
        // forge-lint: disable-next-line(require-revert-in-loop)
        require(bytes(reportDate).length > 0, "report date required");
        // forge-lint: disable-next-line(require-revert-in-loop)
        require(bytes(reportedBy).length > 0, "reporter required");

        if (initialStatus != Status.Reported || bytes(assignedTo).length > 0) {
            // forge-lint: disable-next-line(require-revert-in-loop)
            require(msg.sender == owner, "only owner can preset status");
        }
        if (initialStatus == Status.Reported && bytes(assignedTo).length > 0) {
            initialStatus = Status.Assigned;
        }
        if (initialStatus >= Status.Assigned) {
            // forge-lint: disable-next-line(require-revert-in-loop)
            require(bytes(assignedTo).length > 0, "assigned status requires a team");
        }

        id = ++issueCount;
        issues[id] = Issue({
            id: id,
            issueId: issueId,
            issueType: issueType,
            location: location,
            description: description,
            reportDate: reportDate,
            priority: priority,
            reportedBy: reportedBy,
            reporter: msg.sender,
            assignedTo: assignedTo,
            status: initialStatus,
            createdAt: block.timestamp,
            updatedAt: block.timestamp
        });
        issueByCode[issueId] = id;
        histories[id].push(
            HistoryEntry({
                timestamp: block.timestamp,
                actor: msg.sender,
                status: initialStatus,
                assignedTo: assignedTo,
                comment: ""
            })
        );

        emit IssueCreated(id, issueId, msg.sender);
        if (bytes(assignedTo).length > 0) {
            emit TeamAssigned(id, assignedTo, msg.sender);
        }
        if (initialStatus != Status.Reported) {
            emit StatusUpdated(id, initialStatus, "", msg.sender);
        }
    }

    function _updateIssue(uint256 id, string memory team, Status status, string memory comment) private {
        Issue storage issue = issues[id];
        require(id > 0 && id <= issueCount, "unknown issue");
        require(issue.status != Status.Closed, "issue closed");
        if (status == Status.Reported && bytes(team).length > 0) {
            status = Status.Assigned;
        }
        require(status >= issue.status, "status cannot go back");
        require(status < Status.Assigned || bytes(team).length > 0, "assigned status requires a team");

        bool teamChanged = keccak256(bytes(team)) != keccak256(bytes(issue.assignedTo));
        bool statusChanged = status != issue.status;
        require(teamChanged || statusChanged || bytes(comment).length > 0, "nothing to update");

        issue.assignedTo = team;
        issue.status = status;
        issue.updatedAt = block.timestamp;
        histories[id].push(
            HistoryEntry({
                timestamp: block.timestamp,
                actor: msg.sender,
                status: status,
                assignedTo: team,
                comment: comment
            })
        );

        if (teamChanged) {
            emit TeamAssigned(id, team, msg.sender);
        }
        if (statusChanged) {
            emit StatusUpdated(id, status, comment, msg.sender);
        } else if (bytes(comment).length > 0) {
            emit CommentAdded(id, comment, msg.sender);
        }
    }
}
