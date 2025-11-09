// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract ReportRegistry {
    struct Report {
        address reporter;
        bytes32 issueHash;
        uint256 timestamp;
    }

    mapping(uint256 => Report) private reports;
    mapping(bytes32 => uint256) public reportIdByHash;
    uint256 public reportCount;

    event ReportSubmitted(uint256 indexed reportId, address indexed reporter, bytes32 indexed issueHash, uint256 timestamp);

    function submitReport(bytes32 issueHash) external returns (uint256 reportId) {
        require(issueHash != bytes32(0), "Empty hash");
        require(reportIdByHash[issueHash] == 0, "Duplicate report");

        reportId = ++reportCount;
        reports[reportId] = Report(msg.sender, issueHash, block.timestamp);
        reportIdByHash[issueHash] = reportId;

        emit ReportSubmitted(reportId, msg.sender, issueHash, block.timestamp);
    }

    function getReport(uint256 reportId) external view returns (address reporter, bytes32 issueHash, uint256 timestamp) {
        Report memory r = reports[reportId];
        require(r.timestamp != 0, "Report not found");

        return (r.reporter, r.issueHash, r.timestamp);
    }
}
