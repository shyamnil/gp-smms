<?php

try {
    $pdo = new PDO(
        "mysql:host=127.0.0.1;port=3306;dbname=gp_smms",
        "root",
        ""
    );

    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    echo "Connected successfully!\n";
    echo "Version: " .
        $pdo->query("SELECT VERSION()")->fetchColumn();

} catch (PDOException $e) {
    echo "ERROR: " . $e->getMessage();
}