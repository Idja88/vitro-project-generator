"""Сохранение матрицы: сравнение с сохранённой в Vitro-CAD, а не с запросом.

Перестановка строк и столбцов не меняет папки, но меняет матрицу — её нужно сохранить.
Полностью совпадающую с сохранённой матрицу записывать незачем.
"""

import copy
import json

from tests.fakes import mark, matrix, obj

API = "/api/v1/projects/P1/structure"


def existing_project():
    """Проект, где все папки уже созданы: применение матрицы ничего в СХД не меняет."""
    selection = matrix(
        [
            obj("O1", "Корпус", [mark("M1", "АР", folder="MF1"), mark("M2", "КЖ", folder="MF2")], folder="OF1"),
            obj("O2", "Склад", [mark("M1", "АР", folder="MF3")], folder="OF2"),
        ],
        folder="PF",
    )
    selection["mark_order"] = [{"id": "M1", "number": ""}, {"id": "M2", "number": ""}]
    return selection


def no_folder_changes(fake):
    return all(not fake.updates(ct) for ct in ("CT-PF", "CT-OF", "CT-MF")) and not fake.calls_of("delete_mp_item")


def saved(fake):
    return [u["selection_matrix"] for u in fake.updates("CT-PROJ")]


def test_reordered_rows_are_saved(auth_client, vitro_factory):
    stored = existing_project()
    fake = vitro_factory(saved_matrix=stored)
    request = copy.deepcopy(stored)
    request["objects"].reverse()

    response = auth_client.post(API, json=request)

    assert response.status_code == 201
    assert no_folder_changes(fake)
    assert [o["name"] for o in saved(fake)[0]["objects"]] == ["Склад", "Корпус"]


def test_reordered_columns_are_saved(auth_client, vitro_factory):
    stored = existing_project()
    fake = vitro_factory(saved_matrix=stored)
    request = copy.deepcopy(stored)
    request["mark_order"].reverse()

    auth_client.post(API, json=request)

    assert no_folder_changes(fake)
    assert saved(fake)[0]["mark_order"] == [{"id": "M2", "number": ""}, {"id": "M1", "number": ""}]


def test_identical_matrix_is_not_saved(auth_client, vitro_factory, log_capture):
    stored = existing_project()
    fake = vitro_factory(saved_matrix=stored)

    auth_client.post(API, json=copy.deepcopy(stored))

    assert saved(fake) == []
    assert any("не изменилась" in r["message"] for r in log_capture)


def test_stored_matrix_as_json_string_is_compared_by_content(auth_client, vitro_factory):
    """В Vitro-CAD матрица хранится строкой JSON; сравниваются данные, а не текст."""
    stored = existing_project()
    fake = vitro_factory(saved_matrix=stored)
    # тот же JSON, но с другим порядком ключей и отступами — содержимое идентично
    request = json.loads(json.dumps(stored, indent=2, sort_keys=True))

    auth_client.post(API, json=request)

    assert saved(fake) == []


def test_unreadable_stored_matrix_is_overwritten(auth_client, vitro_factory, monkeypatch, log_capture):
    fake = vitro_factory()
    from vitro_generator import vitro_cad_api

    real_get_item = fake.get_mp_item

    def get_item(token, item_id, query=None):
        if item_id == "P1":
            return {"id": "P1", "fieldValueMap": {"selection_matrix": "{не json"}}
        return real_get_item(token, item_id, query)

    monkeypatch.setattr(vitro_cad_api, "get_mp_item", get_item)

    auth_client.post(API, json=existing_project())

    assert len(saved(fake)) == 1
    assert any(r["level"].name == "WARNING" and "не читается" in r["message"] for r in log_capture)
