#!/bin/sh
# Teste la migration sur une base Postgres locale jetable : ./supabase/test/run.sh "psql -h <hôte> -U postgres"
set -e
PSQL=${1:-psql}
DIR=$(dirname "$0")
$PSQL -q -c "drop database if exists dzoetart_test" -c "create database dzoetart_test"
$PSQL -q -d dzoetart_test -v ON_ERROR_STOP=1 -f "$DIR/00_harness.sql" -f "$DIR/../migrations/001_foyer.sql" -f "$DIR/10_tests.sql" -f "$DIR/20_admin.sql" -f "$DIR/30_epargne.sql" -f "$DIR/40_dettes.sql" -f "$DIR/50_charges.sql" -f "$DIR/60_revenus.sql" -f "$DIR/70_solde_notif.sql" -f "$DIR/80_format_notif.sql" -f "$DIR/90_planning.sql" -f "$DIR/95_planning_arthur.sql" -f "$DIR/99_deux_fois.sql" -f "$DIR/99b_epargne_notif.sql" -f "$DIR/99c_repos_vacances.sql" -f "$DIR/99d_heures.sql" -f "$DIR/99e_jour_fin.sql" -f "$DIR/99f_heure_fin.sql" -f "$DIR/99g_budget_zoe.sql" -f "$DIR/99h_compte_variation.sql" -f "$DIR/99i_repas_qui_lieu.sql"
