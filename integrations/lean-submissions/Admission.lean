namespace LeanSkillAdmission
structure Evidence where
  scanPassed : Bool
  approvedSpec : Bool
  kernelChecked : Bool
  executableCorrespondence : Bool
  issuerTrusted : Bool
  hashesMatch : Bool
  finalizedReadback : Bool

def admits (e : Evidence) : Bool :=
  e.scanPassed && e.approvedSpec && e.kernelChecked &&
  e.executableCorrespondence && e.issuerTrusted &&
  e.hashesMatch && e.finalizedReadback

theorem admission_requires_finalized (e : Evidence) :
    admits e = true → e.finalizedReadback = true := by
  cases e with
  | mk a b c d f g h =>
    cases a <;> cases b <;> cases c <;> cases d <;> cases f <;> cases g <;> cases h <;> decide

theorem admission_requires_proof (e : Evidence) :
    admits e = true → e.kernelChecked = true := by
  cases e with
  | mk a b c d f g h =>
    cases a <;> cases b <;> cases c <;> cases d <;> cases f <;> cases g <;> cases h <;> decide

theorem admission_requires_correspondence (e : Evidence) :
    admits e = true → e.executableCorrespondence = true := by
  cases e with
  | mk a b c d f g h =>
    cases a <;> cases b <;> cases c <;> cases d <;> cases f <;> cases g <;> cases h <;> decide

theorem admission_requires_trust (e : Evidence) :
    admits e = true → e.issuerTrusted = true := by
  cases e with
  | mk a b c d f g h =>
    cases a <;> cases b <;> cases c <;> cases d <;> cases f <;> cases g <;> cases h <;> decide

end LeanSkillAdmission

namespace LeanSkillAdmission

theorem admission_requires_scan (e : Evidence) :
    admits e = true → e.scanPassed = true := by
  cases e with
  | mk a b c d f g h =>
    cases a <;> cases b <;> cases c <;> cases d <;> cases f <;> cases g <;> cases h <;> decide

theorem admission_requires_spec (e : Evidence) :
    admits e = true → e.approvedSpec = true := by
  cases e with
  | mk a b c d f g h =>
    cases a <;> cases b <;> cases c <;> cases d <;> cases f <;> cases g <;> cases h <;> decide

theorem admission_requires_hashes (e : Evidence) :
    admits e = true → e.hashesMatch = true := by
  cases e with
  | mk a b c d f g h =>
    cases a <;> cases b <;> cases c <;> cases d <;> cases f <;> cases g <;> cases h <;> decide

theorem all_gates_suffice (e : Evidence) :
    e.scanPassed = true → e.approvedSpec = true → e.kernelChecked = true →
    e.executableCorrespondence = true → e.issuerTrusted = true →
    e.hashesMatch = true → e.finalizedReadback = true → admits e = true := by
  cases e with
  | mk a b c d f g h =>
    cases a <;> cases b <;> cases c <;> cases d <;> cases f <;> cases g <;> cases h <;> decide

end LeanSkillAdmission

#print axioms LeanSkillAdmission.admission_requires_finalized
#print axioms LeanSkillAdmission.admission_requires_proof
#print axioms LeanSkillAdmission.admission_requires_correspondence
#print axioms LeanSkillAdmission.admission_requires_trust
#print axioms LeanSkillAdmission.admission_requires_scan
#print axioms LeanSkillAdmission.admission_requires_spec
#print axioms LeanSkillAdmission.admission_requires_hashes
#print axioms LeanSkillAdmission.all_gates_suffice
